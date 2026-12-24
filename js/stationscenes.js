// The buddy station's chore scenes: inside the progress ring, a close-up of the kid's own room
// (houseart.js, the kid's furniture and colors) at the spot for the chore, with the kid's buddy
// (rig.js) doing the same chore as the kid: making the bed, brushing its teeth, getting dressed,
// clothes, toys and books away, a shower, vacuuming, dusting; and a generic helper scene (a broom
// and a strip of stars) for any other chore, when the caller asks for it.
//
// The buddy works WITH the kid: most of the time it plainly, rhythmically does the chore, with a
// silly beat every 9 seconds or so (each scene has three, taken in a seeded order, so a long song
// never looks the same twice round). It never finishes before the kid: what shows progress (the
// blanket coming up, how far the head gets through the shirt) stops short of done until the second
// tap, and the finished look (bed made, teeth sparkling, shirt on) is its own short finish beat,
// played at the second tap and ending on a held proud pose.
//
// Phases: 'work' (the ring filling, part 0 to 1), 'over' (the song's time is up but the music plays
// on: the same work, humming along, no nagging), 'quiet' (ten minutes later: resting by the chore,
// humming), 'finish' (the second tap: finishT ms since it).
//
// Everything is a pure function of its inputs (t, part, phase, finishT, phaseT, seed): no clock, no
// Math.random, so films and tests repeat exactly. The pose changes 12 times a second (style A, as
// live.js); the room and the props are style B (houseart.js: warm ramps, outlines in a darker shade
// of the thing's own color, ink only where it meets the floor), one art pixel per room pixel, at the
// buddy's scale. paintScene() paints bytes (no DOM: node tests it); drawScene() puts them on a canvas.

import { ROOM, DRESSER, INK, MESS_ART, paintRoom, sprite, shadow, bedArt, dresserArt, fabric, rampOf, edgeOf, backWall, floors, mirrorArt, towelArt, WD, PORC, CHROME } from './houseart.js';
import { homeLayout } from './furniture.js';
import { buildRig, render } from './rig.js';
import { h2, inEll, grid } from './pixelkit.js';

/** The scene's size in art pixels: square, shown inside the round ring (keep what matters in the circle). */
export const SCENE = { w: 64, h: 64 };
const N = SCENE.w;
const FPS = 12;
const FRAME = 1000 / FPS;

// house chore role -> scene (teeth-night is the same brushing; pajamas are the dressing scene in pajamas)
const ROLE_SCENE = { bed: 'bed', teeth: 'teeth', 'teeth-night': 'teeth', dressed: 'dressed', pajamas: 'dressed', clothes: 'clothes', floor: 'floor', books: 'books', shower: 'shower', vacuum: 'vacuum', dust: 'dust' };
/** The house chore roles (houserules.js HOUSE_CHORES ids) that have a scene. */
export const sceneRoles = Object.keys(ROLE_SCENE);
/**
 * The generic helper scene, for any chore without a scene of its own (a parent's own chore, a
 * chore with no house link): pass it as the role. It is never chosen by itself: sceneFor() of an
 * unknown role stays null, and the caller decides when to show this instead.
 */
export const GENERIC = 'generic';
ROLE_SCENE[GENERIC] = GENERIC;
/** The scene for a house chore role ('bed', 'teeth', 'dressed'), or null when it has none yet. */
export const sceneFor = (role) => (Object.hasOwn(ROLE_SCENE, role) ? ROLE_SCENE[role] : null);
/** The phases a scene draws. */
export const PHASES = ['work', 'over', 'quiet', 'finish'];

// ---------- painting bytes ----------

const RGBA = new Map();
function rgba(c) {
  let v = RGBA.get(c);
  if (v) return v;
  if (c[0] === '#') { const n = parseInt(c.slice(1, 7), 16); v = [n >> 16, (n >> 8) & 255, n & 255, c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1]; }
  else { const m = c.match(/[\d.]+/g).map(Number); v = [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; }
  RGBA.set(c, v);
  return v;
}

/** px(x, y, color) in room pixels, onto a scene's bytes whose top-left is the room's (x0, y0). */
function painter(data, x0, y0, W = N, H = N) {
  return (x, y, c) => {
    if (!c) return;
    const X = Math.round(x) - x0; const Y = Math.round(y) - y0;
    if (X < 0 || Y < 0 || X >= W || Y >= H) return;
    const v = rgba(c); const i = (Y * W + X) * 4;
    if (v[3] >= 1) { data[i] = v[0]; data[i + 1] = v[1]; data[i + 2] = v[2]; data[i + 3] = 255; return; }
    const a = v[3];
    data[i] = data[i] * (1 - a) + v[0] * a; data[i + 1] = data[i + 1] * (1 - a) + v[1] * a; data[i + 2] = data[i + 2] * (1 - a) + v[2] * a; data[i + 3] = 255;
  };
}

/** A little prop from letter rows, outlined like houseart.js sprites (a darker shade of its own color; ink at the floor if ground). Cached. */
const ARTS = new Map();
function art(key, rows, pal, o = {}) {
  let a = ARTS.get(key);
  if (a) return a;
  const w = Math.max(...rows.map((r) => r.length)); const h = rows.length;
  const b = sprite(w, h, (bf) => grid((x, y, c) => bf.set(x, y, c), 0, 0, rows, pal), { ground: o.ground === true, pad: 2 });
  const cells = [];
  b.each((x, y) => { const c = b.get(x, y); if (c && (o.edges !== false || b.tag(x, y) !== 'edge')) cells.push([x, y, c]); });
  a = { cells, w, h, flip: cells.map(([x, y, c]) => [w - 1 - x, y, c]) };
  ARTS.set(key, a);
  return a;
}
const put = (px, a, x, y, flip = false) => { for (const [dx, dy, c] of flip ? a.flip : a.cells) px(x + dx, y + dy, c); };

// ---------- the kid: buddy, furniture, colors ----------

// gear and instruments stay at home while the buddy does a chore (the paws are busy), and so does the wand
function choreBuddy(buddy) {
  const o = { ...(buddy?.outfit || {}) };
  delete o.sport; delete o.music; delete o.background;
  if (o.hand === 'hand-wand') delete o.hand;
  return { species: buddy?.species || 'bear', outfit: o };
}

const rigs = new Map();
function rigOf(buddy) {
  const key = JSON.stringify([buddy.species, buddy.outfit]);
  let r = rigs.get(key);
  if (!r) { r = buildRig(buddy, { background: false }); if (rigs.size > 24) rigs.clear(); rigs.set(key, r); }
  return r;
}

/** What a scene needs from the kid: o.kid (the app's kid) or o.buddy / o.layout / o.color given directly. */
function lookOf(o) {
  const kid = o.kid || {};
  const buddy = choreBuddy(o.buddy || kid.buddy);
  const layout = o.layout || homeLayout(kid);
  const color = /^#[0-9a-f]{6}$/i.test(o.color || kid.color || '') ? (o.color || kid.color) : '#e03131';
  const ids = Object.fromEntries(Object.entries(layout).map(([k, v]) => [k, v?.id || null]));
  return { buddy, layout, color, roomKey: JSON.stringify([ids, color]), rig: rigOf(buddy) };
}

// ---------- the room (cached per kid) ----------

// paintRoom wants a canvas: this stand-in takes the bytes instead (no DOM, so node can paint it too)
function byteCanvas() {
  const c = { width: 0, height: 0, data: null };
  c.getContext = () => ({ canvas: c, putImageData: (img) => { c.data = img.data; } });
  c.ownerDocument = { createElement: byteCanvas };
  return c;
}
const rooms = new Map();
// The room as the house paints it, without the bed (the bed scene paints its own, blanket and all):
// the dresser's top drawer open, the floor tidy (the chore's own stage), no December tree.
function roomBytes(look) {
  let r = rooms.get(look.roomKey);
  if (!r) {
    const c = byteCanvas();
    const res = paintRoom(c, { layout: { ...look.layout, bed: null }, made: true, teeth: false, dresser: false, books: true, mess: 0, shelf: 0, gear: {}, color: look.color });
    r = c.data;
    // the standing pieces (table, chair, corner piece, gear rack, laundry basket) come on their own
    // canvases for the house to sort with the buddy: here they go onto the room, back to front
    for (const pc of [...res.pieces].sort((a, b) => a.foot - b.foot)) {
      const d = pc.canvas.data; if (!d) continue;
      for (let y = 0; y < pc.h; y += 1) for (let x = 0; x < pc.w; x += 1) {
        const X = pc.x + x; const Y = pc.y + y; const i = (y * pc.w + x) * 4;
        if (X < 0 || Y < 0 || X >= ROOM.W || Y >= ROOM.H || !d[i + 3]) continue;
        const j = (Y * ROOM.W + X) * 4; const a = d[i + 3] / 255;
        for (let k = 0; k < 3; k += 1) r[j + k] = Math.round(r[j + k] * (1 - a) + d[i + k] * a);
        r[j + 3] = 255;
      }
    }
    if (rooms.size > 6) rooms.clear();
    rooms.set(look.roomKey, r);
  }
  return r;
}

/** A scene background: the room cut out round the scene's spot, plus the scene's still props. Cached. */
const backs = new Map();
function background(scene, look, which) {
  const key = `${scene.id}|${which}|${look.roomKey}|${scene.key?.(look) || ''}`;
  let bg = backs.get(key);
  if (!bg) {
    const { x0, y0 } = scene.window(look);
    const room = roomBytes(look);
    bg = new Uint8ClampedArray(N * N * 4);
    for (let y = 0; y < N; y += 1) {
      const ry = Math.min(ROOM.H - 1, Math.max(0, y + y0));
      const rx = Math.max(0, x0);
      bg.set(room.subarray((ry * ROOM.W + rx) * 4, (ry * ROOM.W + rx + N) * 4), y * N * 4);
    }
    scene.still?.(painter(bg, x0, y0), look, which);
    if (backs.size > 24) backs.clear();
    backs.set(key, bg);
  }
  return bg;
}

// ---------- time ----------

const fr = (ms) => Math.max(0, Math.floor((ms || 0) / FRAME));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const tri = (f, period) => { const p = ((f % period) + period) % period; return p < period / 2 ? p / (period / 2) : 2 - p / (period / 2); };

/**
 * Where frame f is in a scene's loop. A cycle is three phrases; each phrase is its work beats then
 * a silly beat (gag). The three gags come in a seeded order each cycle (never the same one twice
 * running across cycles), so a five-minute song shows them in many orders.
 * plan: [[beat, frames]...] for each phrase (the gag last, as 'gag').
 */
function locate(f, plan, gags, seed) {
  const lens = plan.map((p) => p.reduce((s, [, n]) => s + n, 0));
  const cycleLen = lens.reduce((a, b) => a + b, 0);
  const c = Math.floor(f / cycleLen);
  let lf = f - c * cycleLen;
  let k = 0;
  while (lf >= lens[k]) { lf -= lens[k]; k += 1; }
  const order = gagOrder(c, gags.length, seed);
  for (const [beat, n] of plan[k]) {
    if (lf < n) return { beat: beat === 'gag' ? gags[order[k % order.length]] : beat, lf, n, cycle: c, phrase: k, slot: c * plan.length + k };
    lf -= n;
  }
  return { beat: plan[k][0][0], lf: 0, n: plan[k][0][1], cycle: c, phrase: k, slot: c * plan.length + k };
}
function gagOrder(c, n, seed) {
  const perm = (cc) => {
    const p = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i -= 1) { const j = Math.floor(h2(cc, i, seed * 31 + 7) * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    return p;
  };
  const p = perm(c);
  // the last gag of the cycle before never comes again straight away
  if (c > 0 && n > 1 && p[0] === perm(c - 1)[n - 1]) p.push(p.shift());
  return p;
}

// ---------- poses (rig.js render takes these) ----------

function pose() {
  return {
    root: { dx: 0, dy: 0 }, body: { stretch: 0, widen: 0 }, head: { dx: 0, dy: 0, rot: 0 },
    earL: { dy: 0, rot: 0 }, earR: { dy: 0, rot: 0 }, armL: { rot: 0 }, armR: { rot: 0 },
    footL: { dx: 0, dy: 0 }, footR: { dx: 0, dy: 0 }, tail: { rot: 0 },
    face: { eye: 'open', mouth: 'happy', lookX: 0, lookY: 0, brow: 0, browUp: false, blush: false, tear: 0 },
    fx: [],
  };
}
/** Alive: a blink every few seconds (seeded), a breath, a tail that wags. */
function alive(p, f, seed, o = {}) {
  const span = 34 + Math.floor(h2(Math.floor(f / 40), 3, seed) * 20);
  if (f % span === 0 && ['open', 'wide', 'half'].includes(p.face.eye)) p.face.eye = 'closed';
  if (!o.still) p.body.stretch += f % 24 < 12 ? 0 : 0.6;
  p.tail.rot = Math.sin(f * (o.wag || 0.7)) * (o.tail ?? 22);
  return p;
}
// a hop: dy over n frames (squash on landing)
function hop(p, lf, n, height = 3) {
  const u = lf / n;
  if (u < 0.15) { p.body.stretch -= 1; p.body.widen = 1; return p; }
  if (u > 0.9) { p.body.stretch -= 1; p.body.widen = 1; return p; }
  p.root.dy -= Math.round(Math.sin(((u - 0.15) / 0.75) * Math.PI) * height);
  p.body.stretch += 0.6;
  return p;
}
function sit(p) { p.body.stretch -= 1; p.root.dy += 1; p.footL.dx = -1; p.footR.dx = 1; return p; }
function tada(p, lf, seed) {
  p.armL.rot = 135; p.armR.rot = -135;
  p.face.eye = 'happy'; p.face.mouth = lf < 14 ? 'excited' : 'proud'; p.face.blush = true;
  if (lf < 10) hop(p, lf, 10, 3);
  p.tail.rot = Math.sin(lf * 0.9) * 26;
  if (lf > 14) p.body.stretch += lf % 36 < 18 ? 0 : 0.6;
  return p;
}

// ---------- the buddy in the scene ----------

const SH = 'rgba(42,24,56,0.22)';
/**
 * Draws the buddy: b = { x, y (its feet, room pixels), face: 1 right / -1 left, pose, f }. The 24 x 24
 * drawing stands on its feet like the house's (.v-buddy: centered, feet at the bottom). Returns the
 * drawing's colors (for props that sit on the face).
 */
function drawBuddy(px, rig, b, o = {}) {
  // a big jump would leave the 24 x 24 drawing at the top: draw it lower, and lift the whole drawing instead
  const extra = Math.min(0, Math.round(b.pose.root.dy) + 2);
  const buf = render(rig, extra ? { ...b.pose, root: { ...b.pose.root, dy: b.pose.root.dy - extra } } : b.pose, b.f || 0);
  const X = Math.round(b.x) - 12; const Y = Math.round(b.y) - 23 + extra;
  if (!o.noShadow) {
    const lift = Math.max(0, -Math.round(b.pose.root.dy));
    for (let x = -5 + Math.min(2, lift); x <= 5 - Math.min(2, lift); x += 1) px(b.x + x, b.y, SH);
  }
  const clipY = o.clipBelow ?? Infinity;
  for (let i = 0; i < 576; i += 1) {
    const c = buf[i];
    if (!c) continue;
    const x = i % 24; const y = (i - x) / 24;
    if (Y + y >= clipY) continue;
    px(X + (b.face < 0 ? 23 - x : x), Y + y, c);
  }
  return buf;
}

/** Where a point of the 24 x 24 drawing (sx, sy) lands in the room, the head's offsets applied (part: 'head' | 'neck' | 'root'). */
function at(b, sx, sy, part = 'head') {
  const p = b.pose; const q = Math.round;
  let dx = q(p.root.dx); let dy = q(p.root.dy);
  if (part !== 'root') dy -= q(p.body.stretch);
  if (part === 'head') { dx += q(p.head.dx) + q(p.head.rot / 9); dy += q(p.head.dy); }
  const x = sx + dx;
  return [Math.round(b.x) - 12 + (b.face < 0 ? 23 - x : x), Math.round(b.y) - 23 + sy + dy];
}
/** The tip of an arm (side 'L' or 'R' in the drawing), in the room. */
function paw(b, side) {
  const a = side === 'L' ? b.pose.armL : b.pose.armR;
  const r = (Math.round(a.rot / 45) * 45 * Math.PI) / 180;
  const [px0, py0] = side === 'L' ? [7.5, 19.5] : [16.5, 19.5];
  return at(b, px0 - 4 * Math.sin(r), py0 + 4 * Math.cos(r), 'neck');
}
const MOUTH = [11.5, 16];

// ---------- little props shared by the scenes ----------

const NOTE = ['..K..', '..KK.', '..K.K', '..K.K', '..K..', 'KKK..', 'KKK..'];   // an eighth note, drawn with no outline: at this size one would fill it in
/** Humming: a note rises from the head every period frames, drifting a little, gone after life frames. */
function notes(px, b, f, o = {}) {
  const period = o.period || 18; const life = o.life || 30;
  for (let k = Math.floor((f - life) / period) + 1; k <= Math.floor(f / period); k += 1) {
    const age = f - k * period;
    if (age < 0 || age >= life) continue;
    const [hx, hy] = at(b, 12, 8);
    const side = h2(k, 5, 3) < 0.5 ? -1 : 1;
    const x = hx + side * (5 + Math.round(age / 10)) + Math.round(Math.sin(age / 4));
    const y = hy - 3 - Math.round(age / 3);
    const col = k % 3 === 2 ? '#c2255c' : '#5f3dc4';
    const a = art(`note${col}`, NOTE, { K: col }, { edges: false });
    if (age > life - 6 && age % 2) continue; // fading out: every other frame (calm, a few frames only)
    put(px, a, x - 2, y - 6);
  }
}
const SPARK = ['..Y..', '.YWY.', 'YWWWY', '.YWY.', '..Y..'];
const SPARK_S = ['.Y.', 'YWY', '.Y.'];
/** A sparkle at (x, y): big, or small; twinkling slowly between the two (never flashing). */
function sparkle(px, x, y, big) {
  put(px, art(big ? 'spark' : 'sparks', big ? SPARK : SPARK_S, { Y: '#ffd43b', W: '#fff9db' }, { edges: false }), x - (big ? 2 : 1), y - (big ? 2 : 1));
}
/** A soft round bubble of radius r (1 to 4) at (x, y): foam white, a pale blue edge, a shine. */
function bubble(px, x, y, r) {
  if (r <= 1) { px(x, y, '#ffffff'); px(x + 1, y, '#9cc4dc'); px(x, y + 1, '#9cc4dc'); return; }
  const R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) {
    const d = Math.hypot(dx, dy);
    if (d > r + 0.2) continue;
    const rim = d > r - 0.9;
    px(x + dx, y + dy, rim ? (dx + dy > 0 ? '#8fb6d0' : '#d8eef8') : 'rgba(255,255,255,0.4)');
  }
  px(x - Math.floor(r / 2), y - Math.floor(r / 2), '#ffffff');
}
/**
 * Foam: round puffs ([x, y, r]...) merged into one white clump, bluish in its lower right, a few
 * tiny bubbles in it, and outlined in a darker shade of itself (so it shows on a white muzzle too).
 */
function foamBlob(px, circles, f = 0) {
  const cells = new Map();
  for (const [cx, cy, r] of circles) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
      const dx = x - cx; const dy = y - cy;
      if (dx * dx + dy * dy <= r * r + 0.3) cells.set(`${x},${y}`, [x, y, dx + dy > r * 0.6 ? '#dcebf5' : '#ffffff']);
    }
  }
  for (const [x, y, c] of cells.values()) px(x, y, h2(x, y, 40 + (f >> 2)) < 0.1 ? '#c6dcea' : c);
  const has = (x, y) => cells.has(`${x},${y}`);
  for (const [x, y, c] of cells.values()) {
    if (!has(x, y + 1)) px(x, y + 1, edgeOf(c, 'bottom'));
    if (!has(x + 1, y)) px(x + 1, y, edgeOf(c, 'right'));
    if (!has(x - 1, y)) px(x - 1, y, edgeOf(c, 'left'));
    if (!has(x, y - 1)) px(x, y - 1, edgeOf(c, 'top'));
  }
}

/**
 * Short folds in cloth, a few pixels long and slanting: -1 on a fold's shaded line, +1 on the lit
 * line just above it, else 0. amt (0 to 1) is how many of the little 7 x 4 cells have one.
 */
function crease(x, y, amt, s = 0) {
  const cx = Math.floor(x / 7); const lx = x - cx * 7;
  if (lx < 1 || lx > 5) return 0;
  const row = (cy) => {
    if (h2(cx, cy, s) >= amt) return null;
    const slope = h2(cx, cy, s + 1) < 0.5 ? 0.5 : -0.5;
    return cy * 4 + 1 + Math.floor(h2(cx, cy, s + 2) * 2) + Math.round((lx - 3) * slope);
  };
  if (row(Math.floor(y / 4)) === y) return -1;
  if (row(Math.floor((y + 1) / 4)) === y + 1) return 1;
  return 0;
}

// ---------- the bed ----------
// The buddy stands at the bed's side and pulls the blanket up toward the pillow, tug by tug, pats
// it flat, and gets up to mischief with it. Progress: the blanket's edge comes up from a heap at the
// foot to a hand's width under the pillow (never the folded-over sheet of a made bed: that is the finish).

function bedGeom(look) {
  const item = look.layout.bed;
  const kind = item?.art || 'bed';
  const w = kind === 'canopy' ? 34 : kind === 'quilt' ? 32 : 30;
  const top = kind === 'canopy' ? 8 : 4;
  const bx = ROOM.at.bed.x; const by = ROOM.at.bed.y;
  const my0 = by + top + 16; const by0 = my0 + 12;
  const g = { item, kind, w, top, bx, by, my0, by0, last: by + 73, foot: by + 74, heap: by + 50 };
  g.side = bx + w + 9; // where the buddy stands (its feet): just off the bed's right side
  g.x0 = Math.round((bx + g.side + 8) / 2) - 32;
  g.y0 = by0 - 16;
  return g;
}

const bareBeds = new Map();
/** The bed without its blanket (the sheet rumpled where the blanket was) and the footboard on its own, to draw over the blanket. */
function bareBed(g) {
  const key = g.item?.id || 'basic';
  let v = bareBeds.get(key);
  if (v) return v;
  const made = bedArt(g.item, true);
  const b = bedArt(g.item, true);
  const ry = (y) => y - g.by; // room row -> the sprite's row
  const keep = (x, y) => g.kind === 'canopy' && (x <= 1 || x >= g.w - 2) && y >= 72; // the canopy's posts
  const side0 = made.get(0, ry(g.my0) + 2); const side1 = made.get(g.w - 1, ry(g.my0) + 2);
  for (let y = ry(g.by0); y <= ry(g.last); y += 1) {
    for (let x = -1; x <= g.w; x += 1) {
      if (keep(x, y)) continue;
      if (x < 0 || x >= g.w) { b.del(x, y); continue; }
      if (x === 0) { b.set(x, y, side0); continue; }
      if (x === g.w - 1) { b.set(x, y, side1); continue; }
      // the sheet, slept in: creased
      const k = crease(x, y, 0.75, 21);
      let c = x < 2 ? PORC[4] : x >= g.w - 2 ? PORC[1] : PORC[3];
      if (k < 0) c = x >= g.w - 3 ? PORC[1] : PORC[2]; else if (k > 0) c = PORC[5];
      b.set(x, y, c);
    }
  }
  const foot = [];
  made.each((x, y) => { const c = made.get(x, y); if (c && (y >= 74 || keep(x, y))) foot.push([x, y, c]); });
  v = { b, made, foot };
  bareBeds.set(key, v);
  return v;
}

/**
 * The blanket on the bed. s: { cover 0..1 (its edge from the heap up to the made line), wrinkle 0..1,
 * pull: px the corner by the buddy is lifted, wave: { a, ph } a flap travelling along it, lump: { x, y }
 * something wriggling under it }.
 */
function drawBlanket(px, g, look, s) {
  const look2 = g.item?.look || { c: 'teal', p: 'plain' };
  const L = lerp(g.heap, g.by0, clamp(s.cover, 0, 1));
  const off = Math.round(L - g.by0); // the pattern slides with the blanket
  const lumpy = Math.max(0, 1 - s.cover / 0.55);
  const tops = [];
  for (let x = 0; x < g.w; x += 1) {
    const u = x / (g.w - 1);
    let t = L - (s.pull || 0) * u ** 1.6;
    t += lumpy * (Math.sin(x * 0.9) * 2 + Math.sin(x * 0.37 + 1) * 2);
    if (s.wave?.a) t += Math.sin(x * 0.55 + s.wave.ph) * s.wave.a * (0.3 + 0.7 * u);
    tops.push(Math.round(clamp(t, g.my0 + 2, g.last)));
  }
  // drooping over the side by the buddy while it is still a heap
  const droop = Math.round(3 * lumpy);
  const cells = new Map();
  const set = (x, y, c) => cells.set(`${x},${y}`, [x, y, c]);
  for (let x = 0; x < g.w + droop; x += 1) {
    const top = x < g.w ? tops[x] : Math.max(tops[g.w - 1] + 6 + (x - g.w) * 3, g.last - 14);
    for (let y = top; y <= g.last + (x >= g.w ? 2 : 0); y += 1) {
      const lx = x; const ly = y - g.by - off;
      // folds, fewer as it is smoothed (they slide with the blanket)
      let k = crease(lx, ly, 0.1 + 0.7 * clamp(s.wrinkle, 0, 1), 5);
      if (lumpy > 0.3 && Math.sin(lx * 0.75 + ly * 0.5) + Math.sin(ly * 0.95 - lx * 0.4) * 0.8 > 1.1) k = 1;
      if (x < 2) k = Math.max(k, 1);
      if (x >= g.w - 2) k = -1;
      if (y === top) k = 2; else if (y === top + 1) k = Math.max(k, 1);
      if (s.wave?.a && y > top + 1) {
        // a flap runs across it in bands of light and shade
        const w = Math.sin(x * 0.45 + y * 0.25 + s.wave.ph);
        if (w > 0.55) k = Math.min(2, k + 1); else if (w < -0.7) k = Math.max(-1, k - 1);
      }
      if (s.lump) {
        // something under the blanket: a bump, lit on its upper left, shaded down its lower right
        const dx = (x + g.bx - s.lump.x) / (s.lump.rx || 7); const dy = (y - s.lump.y) / (s.lump.ry || 4.5);
        const d = dx * dx + dy * dy;
        if (d < 1) { const l = -(dx + dy * 1.3); k = d > 0.6 && l < -0.2 ? -1 : l > 0.45 ? 2 : 1; }
        else if (d < 1.5 && dx + dy > 0.4) k = -2;
      }
      set(g.bx + x, y, fabric(look2, lx, ly, k));
    }
  }
  // the lump pushes the edge up where it is close to it
  // outline: a darker shade of the blanket all round, on the sheet and the floor
  const has = (x, y) => cells.has(`${x},${y}`);
  for (const [x, y, c] of cells.values()) px(x, y, c);
  for (const [x, y, c] of cells.values()) {
    if (!has(x, y - 1) && y - 1 >= g.my0) px(x, y - 1, edgeOf(c, 'top'));
    if (!has(x + 1, y)) px(x + 1, y, edgeOf(c, 'right'));
    if (!has(x - 1, y)) px(x - 1, y, edgeOf(c, 'left'));
  }
  return tops;
}

/** The blanket lump over the buddy (tangled): a dome of blanket wobbling where the buddy is. */
function drawLump(px, g, look, x, y, o = {}) {
  const look2 = g.item?.look || { c: 'teal', p: 'plain' };
  const w = 8 + (o.wide || 0); const h = o.h || 16;
  const cells = [];
  for (let dy = -h; dy <= 0; dy += 1) {
    const v = (dy + h) / h; // 0 at the top
    const half = Math.round(w * Math.sqrt(clamp(v * 1.25, 0, 1)) * (v > 0.75 ? 1 + (v - 0.75) * 0.6 : 1));
    for (let dx = -half; dx <= half; dx += 1) {
      const fold = Math.sin(dx * 0.8 + dy * 0.6 + (o.ph || 0)) + Math.sin(dy * 1.1 - dx * 0.5);
      let k = dx < -half + 2 ? 1 : dx > half - 2 ? -1 : fold > 1 ? 1 : fold < -1 ? -1 : 0;
      if (v < 0.15) k = 2;
      if (dy === 0 && (dx + (o.ph || 0) * 3) % 3 === 0) continue; // a wavy hem
      cells.push([x + dx, y + dy, fabric(look2, dx + 40, dy + 40, k)]);
    }
  }
  const has = new Set(cells.map(([a, b]) => `${a},${b}`));
  for (const [a, b, c] of cells) px(a, b, c);
  for (const [a, b, c] of cells) {
    if (!has.has(`${a},${b - 1}`)) px(a, b - 1, edgeOf(c, 'top'));
    if (!has.has(`${a + 1},${b}`)) px(a + 1, b, edgeOf(c, 'right'));
    if (!has.has(`${a - 1},${b}`)) px(a - 1, b, edgeOf(c, 'left'));
    if (!has.has(`${a},${b + 1}`) && b === y) px(a, b + 1, INK);
  }
}

const BED = {
  id: 'bed',
  key: (look) => look.layout.bed?.id || 'basic',
  window: (look) => { const g = bedGeom(look); return { x0: g.x0, y0: g.y0 }; },
  still(px, look, which) {
    const g = bedGeom(look);
    const v = bareBed(g);
    shadow(px, g.bx + g.w / 2 + 2, g.by + 78, g.w / 2 + 1, 2, 0.22);
    (which === 'done' ? v.made : v.b).blit(px, g.bx, g.by);
  },
  plan: [
    [['tug', 40], ['pat', 30], ['gag', 48]],
    [['pat', 30], ['tug', 40], ['gag', 48]],
    [['tug', 28], ['smooth', 24], ['tug', 18], ['gag', 48]],
  ],
  gags: ['tangle', 'sneak', 'flap'],
};

// The blanket's cover for the song's progress: from the heap (0.08) to just under the pillow (0.78).
const bedCover = (part) => 0.08 + 0.7 * clamp(part, 0, 1);

BED.frame = function bedFrame(o, look) {
  const g = bedGeom(look);
  const f = o.f;
  const p = pose();
  const s = { cover: bedCover(o.phase === 'work' ? o.part : 1), wrinkle: 1 - 0.75 * clamp(o.phase === 'work' ? o.part : 1, 0, 1), pull: 0 };
  const L = lerp(g.heap, g.by0, s.cover);
  const st = { blanket: s, b: { x: g.side, y: Math.round(L) + 4, face: -1, pose: p, f }, fx: [] };
  const b = st.b;
  const humming = o.phase === 'over';
  if (o.phase === 'finish') return bedFinish(o, g, st);
  if (o.phase === 'quiet') return bedQuiet(o, g, st);
  const at0 = locate(f, BED.plan, BED.gags, o.seed);
  const { beat, lf, n } = at0;
  alive(p, f, o.seed);
  p.face.lookX = 1;
  if (beat === 'tug') {
    // grab the blanket's edge and tug it up toward the pillow, again and again
    const tp = lf % 10;
    const pulls = [0, 0, 2, 4, 5, 4, 3, 2, 1, 0];
    s.pull = pulls[tp];
    p.armL.rot = -90; p.armR.rot = -90;
    if (tp >= 2 && tp <= 6) { p.armL.rot = -135; p.armR.rot = -135; p.root.dx = -1; p.body.stretch = 1; p.face.brow = -0.8; p.face.mouth = 'proud'; }
    if (tp === 7) p.footL.dy = -1;
    b.y = Math.round(L - s.pull * 0.6) + 4;
    if (humming && tp < 2) p.face.eye = 'happy';
  } else if (beat === 'pat' || beat === 'smooth') {
    // walk down the bed's side patting the blanket flat, and back up
    const u = lf / (n - 1);
    const down = beat === 'pat' ? tri(lf, n) : u;
    b.y = Math.round(lerp(L + 4, g.last + 2, ease(down)));
    if (beat === 'smooth') b.y = Math.round(L + 4 + Math.sin(u * Math.PI) * 6);
    const pt = lf % 6;
    p.armR.rot = pt < 3 ? -90 : -45; p.armL.rot = pt < 3 ? -45 : -90;
    (lf % 4 < 2 ? p.footL : p.footR).dy = -1;
    p.face.mouth = humming ? (lf % 12 < 6 ? 'o' : 'happy') : 'happy';
    s.wrinkle *= 0.9;
  } else if (beat === 'tangle') bedTangle(lf, g, st, look);
  else if (beat === 'sneak') bedSneak(lf, g, st, L);
  else if (beat === 'flap') bedFlap(lf, g, st, L);
  if (humming && !['tangle', 'sneak', 'flap'].includes(beat)) st.hum = true;
  // the very first second: a hop, ready to go
  if (f < 12 && o.phase === 'work') { hop(p, f, 12, 3); p.face.eye = 'happy'; p.face.mouth = 'excited'; }
  return st;
};

function bedTangle(lf, g, st, look) {
  const { b, blanket: s } = st; const p = b.pose;
  if (lf < 6) {
    // a big wind-up
    p.armL.rot = -135; p.armR.rot = -135; p.root.dx = -1; p.body.stretch = 1;
    p.face.brow = -0.8; p.face.mouth = 'proud';
    s.pull = lf;
    b.y -= Math.round(lf * 0.4);
  } else if (lf < 8) {
    // YANK: the blanket flies up off the bed and over the buddy
    p.armL.rot = 180; p.armR.rot = 180; p.root.dx = -1; p.root.dy = -1;
    p.face.eye = 'wide'; p.face.mouth = 'o';
    st.flying = lf - 6;
    s.off = true;
  } else if (lf < 33) {
    // all tangled up: a blanket lump wobbling about, the tail sticking out
    s.off = true;
    const w = lf - 8;
    st.lump = { dx: w % 8 < 4 ? 0 : 1, hop: w >= 10 && w < 18 ? Math.round(Math.sin(((w - 10) / 8) * Math.PI) * 2) : 0, ph: Math.floor(w / 3) };
    p.root.dx = st.lump.dx * (b.face < 0 ? -1 : 1); p.root.dy = -st.lump.hop;
    (w % 6 < 3 ? p.footL : p.footR).dy = -1;
    p.tail.rot = Math.sin(lf * 1.3) * 30;
  } else if (lf < 39) {
    // POP: the head comes out the top
    s.off = true;
    st.cape = lf - 33;
    p.face.eye = lf < 36 ? 'wide' : 'open'; p.face.mouth = 'o'; p.face.browUp = true;
    p.root.dy = lf < 35 ? -2 : 0; p.armL.rot = 135; p.armR.rot = -135;
    p.earL.rot = -20; p.earR.rot = -20;
  } else {
    // shake it off back onto the bed, and bounce: that was fun
    if (lf < 41) { s.off = true; st.flying = 3 + (lf - 39); }
    hop(p, (lf - 39) % 5, 5, 2);
    p.face.eye = 'happy'; p.face.mouth = 'excited';
    p.armL.rot = 45; p.armR.rot = -45;
  }
}

function bedSneak(lf, g, st, L) {
  const { b, blanket: s } = st; const p = b.pose;
  const mid = g.bx + Math.round(g.w / 2);
  if (lf < 5) {
    // a hop up onto the bed, diving under the blanket
    b.x = Math.round(lerp(g.side, g.bx + g.w - 6, lf / 4));
    b.y = Math.round(lerp(L + 4, g.last - 2, lf / 4));
    hop(p, lf, 5, 4); p.face.eye = 'happy'; p.face.mouth = 'excited';
    if (lf >= 3) st.under = true;
  } else if (lf < 20) {
    // a lump wriggles up the bed under the blanket
    st.hidden = true;
    const u = (lf - 5) / 14;
    s.lump = { x: Math.round(lerp(g.bx + g.w - 7, mid, u)) + (lf % 4 < 2 ? 1 : 0), y: Math.round(lerp(g.last - 4, L + 7, u)), rx: lf % 4 < 2 ? 7 : 6, ry: lf % 4 < 2 ? 4.5 : 5 };
  } else if (lf < 34) {
    // peekaboo! the head pops out at the top
    st.under = true;
    b.x = mid; b.y = Math.round(L) + 4 + (lf < 22 ? 22 - lf : 0) * 3;
    p.face.lookX = lf < 27 ? (lf % 6 < 3 ? -1 : 1) : 0;
    p.face.eye = lf < 27 ? 'open' : 'happy';
    p.face.mouth = lf < 27 ? 'happy' : 'excited';
    if (lf >= 27) p.head.dx = lf % 4 < 2 ? 0 : 1;
    s.lump = { x: mid, y: Math.round(L) + 6 };
  } else if (lf < 42) {
    // back under, and the lump wriggles down again
    st.hidden = true;
    const u = (lf - 34) / 7;
    s.lump = { x: Math.round(lerp(mid, g.bx + g.w - 6, u)), y: Math.round(lerp(L + 7, g.last - 4, u)), rx: lf % 4 < 2 ? 7 : 6, ry: lf % 4 < 2 ? 4.5 : 5 };
  } else {
    // out on the side again, with a shake
    hop(p, lf - 42, 6, 3);
    p.face.eye = 'happy'; p.face.mouth = 'excited';
    p.armL.rot = 45; p.armR.rot = -45;
  }
}

function bedFlap(lf, g, st) {
  const { b, blanket: s } = st; const p = b.pose;
  p.armL.rot = -90; p.armR.rot = -90;
  if (lf < 36) {
    // flap flap: a wave runs along the blanket, ears blown back
    const up = lf % 6 < 3;
    s.pull = up ? 5 : 0;
    s.wave = { a: lf < 4 ? lf * 0.75 : 3, ph: lf * 1.1 };
    p.armL.rot = up ? -135 : -45; p.armR.rot = up ? -135 : -45;
    p.root.dy = up ? -1 : 0;
    p.face.eye = 'happy'; p.face.mouth = 'excited';
    p.earL.rot = -40; p.earR.rot = -40;
    p.tail.rot = Math.sin(lf * 1.6) * 30;
  } else {
    // and smooth it down again
    s.wave = { a: Math.max(0, 2 - (lf - 36) * 0.3), ph: lf * 1.1 };
    const pt = lf % 6;
    p.armR.rot = pt < 3 ? -90 : -45; p.armL.rot = pt < 3 ? -45 : -90;
    p.face.mouth = 'happy';
  }
}

function bedQuiet(o, g, st) {
  const { b, blanket: s } = st; const p = b.pose; const f = o.f;
  const pt = fr(o.phaseT ?? 1e9);
  // sitting with its back to the bed, humming; a stretch and a yawn first
  b.x = g.side - 1; b.y = Math.round(lerp(g.heap, g.by0, s.cover)) + 12;
  alive(p, f, o.seed, { wag: 0.25, tail: 14, still: true });
  if (pt < 14) {
    p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o';
    return st;
  }
  sit(p);
  p.body.stretch += f % 36 < 18 ? 0 : 0.6;
  p.face.eye = 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy';
  p.head.dx = f % 48 < 24 ? 0 : 1;
  b.face = 1;
  st.hum = { period: 24, life: 36 };
  return st;
}

function bedFinish(o, g, st) {
  const { b, blanket: s } = st; const p = b.pose; const f = fr(o.finishT);
  const L0 = lerp(g.heap, g.by0, s.cover);
  alive(p, f, o.seed, { still: f > 20 });
  s.wrinkle = 0.25;
  if (f < 3) { p.armL.rot = -90; p.armR.rot = -90; b.y = Math.round(L0) + 4; p.face.brow = -0.8; p.face.mouth = 'proud'; }
  else if (f < 7) {
    // WHOOSH: the blanket goes all the way up, smooth
    const u = (f - 2) / 4;
    s.cover = lerp(s.cover, 1, u); s.wrinkle = 0.25 * (1 - u); s.pull = 3 * (1 - u);
    p.armL.rot = -135; p.armR.rot = -135; p.root.dx = -1; p.body.stretch = 1;
    b.y = Math.round(lerp(L0, g.by0, u)) + 4;
    p.face.eye = 'happy'; p.face.mouth = 'excited';
  } else {
    st.made = true;
    b.y = Math.round(g.by0 + 12);
    b.face = 1;
    tada(p, f - 7, o.seed);
    st.sparkles = f - 7;
  }
  return st;
}

BED.draw = function bedDraw(px, st, look, o) {
  const g = bedGeom(look);
  const v = bareBed(g);
  const { b, blanket: s } = st;
  if (!st.made) {
    if (st.under && !st.hidden) drawBuddy(px, look.rig, b, { noShadow: true });
    if (!s.off) drawBlanket(px, g, look, s);
    for (const [x, y, c] of v.foot) px(g.bx + x, g.by + y, c);
  }
  if (!st.hidden && !st.under) drawBuddy(px, look.rig, b);
  if (st.flying != null) {
    // the blanket in the air: a big sail from the bed over the buddy, then dropping on it
    const k = st.flying;
    if (k <= 1) drawLump(px, g, look, b.x - 4, b.y - 8 - (1 - k) * 6, { h: 12, wide: 6, ph: k });
    else drawLump(px, g, look, b.x - 8 - (k - 2) * 6, b.y - 6, { h: 9, wide: 4, ph: k });
  }
  // (a little toward the bed, so the tail sticks out behind, and the feet shuffle underneath)
  if (st.lump) drawLump(px, g, look, b.x + b.face * (1 + st.lump.dx), b.y - 2 - st.lump.hop, { ph: st.lump.ph });
  if (st.cape != null) drawLump(px, g, look, b.x, b.y - 1, { h: 6, wide: 2, ph: st.cape });
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.sparkles != null) {
    const spots = [[g.bx + 6, g.by0 + 4], [g.bx + g.w - 6, g.by0 + 12], [g.bx + g.w / 2, g.last - 6]];
    spots.forEach(([x, y], i) => { const a = st.sparkles - i * 4; if (a >= 0) sparkle(px, Math.round(x), y, Math.floor((a + i * 5) / 9) % 2 === 0); });
  }
};

// ---------- the teeth ----------

const SINK = ROOM.at.sink;
// the buddy on its step stool in front of the sink
const TEETH_AT = { x: SINK.x + 10, y: 52 };
const STOOL = { x: TEETH_AT.x - 7, y: TEETH_AT.y, w: 14, h: 10 };

/** The sink as houseart.js paints it, without its cup and toothbrush (they are the scene's to move). */
function sinkBare() {
  return sprite(20, 46, (b) => {
    for (let y = 18; y < 28; y += 1) for (let x = 0; x < 20; x += 1) {
      if (!inEll(x, y, 10, 22, 10, 6)) continue;
      const bowl = inEll(x, y, 10, 21.5, 7, 3.4);
      b.set(x, y, bowl ? (y < 21 ? PORC[1] : PORC[2]) : y < 21 ? PORC[5] : y > 25 ? PORC[2] : PORC[4]);
    }
    b.set(9, 22, CHROME[1]); b.set(10, 22, CHROME[0]);
    grid((x, y, c) => b.set(x, y, c), 8, 15, ['.hh.', 'cccc', '..c.', '..c.'], { h: '#e03131', c: CHROME[3] });
    for (let y = 28; y < 46; y += 1) for (let x = 7; x < 13; x += 1) { const flare = y > 42 ? 1 : 0; b.set(x, y, x === 7 ? PORC[4] : x === 12 ? PORC[1] : PORC[3]); if (flare) { b.set(6, y, PORC[3]); b.set(13, y, PORC[1]); } }
    grid((x, y, c) => b.set(x, y, c), 2, 16, ['bbbbbr', 'bwwbbr', 'bbbbbr'], { b: '#ffffff', w: '#4dabf7', r: '#e03131' });
  });
}
const CUP = { x: SINK.x + 15, y: SINK.y + 15 };
const CUP_ROWS = ['cCc', 'cCc', 'ccc'];
const CUP_PAL = { c: '#6ea0f0', C: '#c0dcff' };
// the cup standing on the sink: outlined on its top and sides only, as in the sink's own drawing
function cupHome(px) {
  grid(px, CUP.x, CUP.y, CUP_ROWS, CUP_PAL);
  for (let i = 0; i < 3; i += 1) px(CUP.x + i, CUP.y - 1, edgeOf(i === 1 ? CUP_PAL.C : CUP_PAL.c, 'top'));
  for (let j = 0; j < 2; j += 1) { px(CUP.x - 1, CUP.y + j, edgeOf(CUP_PAL.c, 'left')); px(CUP.x + 3, CUP.y + j, edgeOf(CUP_PAL.c, 'right')); }
}
// the toothbrush lying on the basin's front edge (as the room shows it before brushing)
const BRUSH_DOWN = ['.......ww', 'gggggggWW', '.......pp'];
const BRUSH_PAL = { g: '#4ac0a0', w: '#9ad8ff', W: '#ffffff', p: '#ffffff', G: '#8ae0c4' };
// in the paw: bristles (with paste) in the mouth, the handle out to the side
const BRUSH_HAND = ['pp.....', 'WWgGggg'];
// back in its cup (the room's look once teeth are brushed)
const BRUSH_CUP = ['..w', '.wg', '.g.', 'g..', 'g..', 'g..'];

function stoolArt(color) {
  const C = rampOf(color);
  return sprite(STOOL.w, STOOL.h, (b) => {
    for (let x = 0; x < STOOL.w; x += 1) { b.set(x, 0, C[5]); b.set(x, 1, x < 2 ? C[4] : x > STOOL.w - 3 ? C[2] : C[3]); b.set(x, 2, C[1]); }
    // a little star painted on the step
    for (const [x, y] of [[6, 1], [7, 1]]) b.set(x, y, '#fff4c8');
    for (const [lx, d] of [[1, 0], [STOOL.w - 3, 1]]) for (let y = 3; y < STOOL.h; y += 1) { b.set(lx, y, d ? WD[2] : WD[3]); b.set(lx + 1, y, d ? WD[1] : WD[2]); }
    for (let x = 3; x < STOOL.w - 3; x += 1) b.set(x, 6, WD[2]);
  });
}

const TEETH = {
  id: 'teeth',
  window: () => ({ x0: SINK.x - 20, y0: 5 }),
  still(px, look, which) {
    // the sink's corner painted again, without the cup and the brush the scene moves
    const x0 = SINK.x - 3; const x1 = SINK.x + 23; const y0 = SINK.y - 3; const y1 = SINK.y + 49;
    const clip = (x, y, c) => { if (x >= x0 && x < x1 && y >= y0 && y < y1) px(x, y, c); };
    backWall(clip); floors(clip);
    mirrorArt().blit(px, SINK.x + 2, SINK.y + 1);
    sinkBare().blit(px, SINK.x, SINK.y);
    towelArt().blit(clip, ROOM.at.towel.x, ROOM.at.towel.y);
    shadow(px, STOOL.x + STOOL.w / 2, STOOL.y + STOOL.h, STOOL.w / 2, 1.2, 0.22);
    stoolArt(look.color).blit(px, STOOL.x, STOOL.y);
    if (which === 'done') { const a = art('brushcup', BRUSH_CUP, BRUSH_PAL); put(px, a, CUP.x, CUP.y - 6); }
  },
  plan: [
    [['front', 30], ['side+', 30], ['gag', 42]],
    [['side-', 30], ['spit', 22], ['front', 24], ['gag', 42]],
    [['updown', 30], ['gargle', 60]],
  ],
  gags: ['beard', 'bubble', 'dance'],
};

TEETH.frame = function teethFrame(o) {
  const f = o.f;
  const p = pose();
  const b = { x: TEETH_AT.x, y: TEETH_AT.y, face: 1, pose: p, f };
  const st = { b, brush: 'hand', cup: 'home', foam: 0, fx: [] };
  if (o.phase === 'finish') return teethFinish(o, st);
  if (o.phase === 'quiet') return teethQuiet(o, st);
  const { beat, lf, n } = locate(f, TEETH.plan, TEETH.gags, o.seed);
  alive(p, f, o.seed, { tail: 16 });
  const humming = o.phase === 'over';
  // brushing: the brush in the right paw, at the mouth; foam builds up as it goes
  const brushing = (side, vertical) => {
    p.armR.rot = 135;
    const sc = lf % 4;
    st.brushAt = { dx: side * 2 + (vertical ? 0 : [0, 1, 0, -1][sc]), dy: vertical ? [0, -1, 0, 1][sc] : 0 };
    p.head.dx = side ? -side : 0;
    p.face.lookX = side; p.face.mouth = 'excited';
    if (lf % 8 < 4) p.head.dx += vertical ? 0 : 1;
    st.foam = Math.min(1, 0.25 + lf / n);
    if (humming && lf % 16 < 8) p.face.eye = 'happy';
  };
  if (beat === 'front') brushing(0, false);
  else if (beat === 'side+') brushing(1, false);
  else if (beat === 'side-') brushing(-1, false);
  else if (beat === 'updown') brushing(0, true);
  else if (beat === 'spit') teethSpit(lf, st);
  else if (beat === 'gargle') teethGargle(lf, st);
  else if (beat === 'beard') teethBeard(lf, st);
  else if (beat === 'bubble') teethBubble(lf, st);
  else if (beat === 'dance') { brushing(0, false); hop(p, lf % 12, 12, 2); p.face.eye = 'happy'; p.tail.rot = Math.sin(lf * 2) * 30; p.earL.rot = lf % 12 < 6 ? 20 : -20; p.earR.rot = -p.earL.rot; st.dance = lf; }
  if (humming && ['front', 'side+', 'side-', 'updown'].includes(beat)) st.hum = true;
  if (f < 12 && o.phase === 'work') { st.brush = 'down'; st.foam = 0; hop(p, f, 12, 3); p.face.eye = 'happy'; p.face.mouth = 'excited'; if (f > 7) { st.brush = 'hand'; p.armR.rot = 135; st.brushAt = { dx: 0, dy: 0 }; } }
  return st;
};

function teethSpit(lf, st) {
  const p = st.b.pose;
  st.brushAt = { dx: 4, dy: 3 }; p.armR.rot = 90;
  if (lf < 6) { st.foam = 1; p.face.mouth = 'happy'; p.head.dy = -1; p.root.dy = -1; p.body.stretch = 1; }
  else if (lf < 12) { p.face.mouth = 'o'; p.root.dy = -2; p.body.stretch = 1; st.spit = lf - 6; st.foam = 0.4; p.face.eye = 'closed'; }
  else { st.foam = 0; st.splash = lf - 12; p.face.eye = lf < 16 ? 'happy' : 'open'; p.face.mouth = 'happy'; p.head.dx = lf % 4 < 2 ? 1 : -1; }
}

function teethGargle(lf, st) {
  const p = st.b.pose;
  st.brush = 'down';
  if (lf < 8) {
    // hop up for the cup
    p.armR.rot = lf < 3 ? -135 : 180; p.root.dy = lf >= 2 && lf < 6 ? -2 : 0; p.face.lookY = -1; p.face.lookX = 1;
    st.cup = lf < 3 ? 'home' : 'fetch'; st.cupT = (lf - 3) / 4;
  } else if (lf < 14) {
    // a sip
    p.armR.rot = 135; st.cup = 'sip'; p.face.eye = 'closed'; p.face.mouth = 'o';
  } else if (lf < 42) {
    // the big gargle: head back, eyes shut, bubbles burbling up, bouncing along
    p.armR.rot = 45; p.armL.rot = lf % 8 < 4 ? 90 : 135; st.cup = 'low';
    p.head.dy = -1; p.face.lookY = -1; p.face.eye = 'closed'; p.face.mouth = 'o';
    p.head.dx = lf % 4 < 2 ? 0 : 1; p.root.dy = lf % 6 < 3 ? -1 : 0;
    st.gargle = lf - 14;
    p.earL.rot = lf % 6 < 3 ? 15 : -15; p.earR.rot = -p.earL.rot;
    p.tail.rot = Math.sin(lf * 1.4) * 30;
  } else if (lf < 50) {
    // and spit it out in the sink
    p.armR.rot = 45; st.cup = 'low';
    p.face.mouth = 'o'; p.root.dy = -2; p.body.stretch = 1; st.spit = lf - 42;
  } else {
    // cup back, brush up
    st.cup = lf < 54 ? 'fetch' : 'home'; st.cupT = 1 - (lf - 50) / 4;
    p.armR.rot = lf < 54 ? 180 : 135; st.brush = lf < 55 ? 'down' : 'hand'; st.brushAt = { dx: 0, dy: 0 };
    p.face.eye = 'happy'; p.face.mouth = 'excited';
    st.splash = lf - 50;
  }
}

function teethBeard(lf, st) {
  const p = st.b.pose;
  p.armR.rot = 135; st.brushAt = { dx: [0, 1, 0, -1][lf % 4], dy: 0 };
  p.face.mouth = 'excited';
  if (lf < 16) st.beard = lf / 15;
  else if (lf < 30) {
    st.beard = 1; st.brushAt = { dx: 3, dy: 2 }; p.armR.rot = 90;
    p.face.eye = lf < 22 ? 'wide' : 'happy'; p.face.mouth = lf < 22 ? 'o' : 'excited'; p.face.browUp = lf < 22;
    if (lf >= 22) { p.root.dy = lf % 4 < 2 ? -1 : 0; p.face.blush = true; }
    if (lf < 22) p.root.dy = -1;
  } else { st.beard = 1 - (lf - 30) / 11; st.pops = lf - 30; p.face.eye = 'happy'; }
}

function teethBubble(lf, st) {
  const p = st.b.pose;
  p.armR.rot = 90; st.brushAt = { dx: 3, dy: 2 }; st.foam = 0.5;
  const [mx, my] = at(st.b, MOUTH[0], MOUTH[1]);
  if (lf < 10) { p.face.mouth = 'o'; st.bubble = { x: mx, y: my - 1, r: 1 + Math.floor(lf / 3) }; }
  else if (lf < 30) {
    const u = (lf - 10) / 20;
    st.bubble = { x: mx + Math.round(Math.sin(u * 6) * 3), y: Math.round(my - 2 - Math.sin(u * Math.PI) * 14), r: 3 };
    p.face.lookY = -1; p.face.lookX = Math.sin(u * 6) > 0.3 ? 1 : Math.sin(u * 6) < -0.3 ? -1 : 0; p.face.mouth = 'happy';
  } else if (lf < 33) { st.pop = { x: mx, y: my - 4, k: lf - 30 }; p.face.eye = 'closed'; p.head.dy = 1; }
  else { p.face.eye = 'happy'; p.face.mouth = 'excited'; p.root.dy = lf % 4 < 2 ? -1 : 0; p.face.blush = true; }
}

function teethQuiet(o, st) {
  const p = st.b.pose; const f = o.f; const pt = fr(o.phaseT ?? 1e9);
  st.brush = 'down'; st.foam = 0;
  alive(p, f, o.seed, { wag: 0.25, tail: 12, still: true });
  if (pt < 14) { p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o'; return st; }
  sit(p);
  p.body.stretch += f % 36 < 18 ? 0 : 0.6;
  // swinging its feet on the stool, humming
  p.footL.dy = f % 24 < 12 ? -1 : 0; p.footR.dy = f % 24 < 12 ? 0 : -1;
  p.face.eye = 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy';
  st.hum = { period: 24, life: 36 };
  return st;
}

function teethFinish(o, st) {
  const p = st.b.pose; const f = fr(o.finishT);
  alive(p, f, o.seed, { still: f > 24 });
  if (f < 6) { p.face.mouth = 'o'; p.root.dy = -2; p.body.stretch = 1; st.spit = f; st.brushAt = { dx: 4, dy: 3 }; p.armR.rot = 90; }
  else if (f < 12) { st.brush = f < 9 ? 'reach' : 'cup'; st.reach = (f - 6) / 3; p.armR.rot = 180; p.root.dy = f < 10 ? -2 : 0; st.splash = f - 6; p.face.eye = 'happy'; }
  else {
    st.brush = 'cup';
    tada(p, f - 12, o.seed);
    p.face.mouth = 'excited';
    st.grin = f - 12;
  }
  return st;
}

TEETH.draw = function teethDraw(px, st, look, o) {
  const { b } = st; const p = b.pose;
  if (st.cup === 'home') cupHome(px);
  if (st.brush === 'down') put(px, art('brushdown', BRUSH_DOWN, BRUSH_PAL, { edges: false }), SINK.x + 1, SINK.y + 23);
  if (st.brush === 'cup') put(px, art('brushcup', BRUSH_CUP, BRUSH_PAL), CUP.x, CUP.y - 6);
  if (st.brush === 'cup') cupHome(px);
  drawBuddy(px, look.rig, b);
  const [mx, my] = at(b, MOUTH[0], MOUTH[1]);
  // foam round the mouth, more as the brushing goes on, spilling past the muzzle; a big beard in the gag
  if (st.foam > 0 || st.beard) {
    const puffs = [[-3, 1, 1.6], [3, 1, 1.6], [0, 2, 1.4], [-5, 2, 1.2], [5, 2, 1.3], [-2, 3, 1.2], [2, 4, 1.1], [6, 0, 1]];
    const nShow = Math.round(puffs.length * Math.min(1, st.foam || 0));
    const wob = Math.floor(o.f / 3) % 2;
    const circles = puffs.slice(0, nShow).map(([dx, dy, r], i) => [mx + dx, my + dy + (i % 2 ? wob : 0), r]);
    if (st.beard) {
      const k = st.beard;
      circles.push([mx, my + 2 + k * 2, 2 + k * 2.6], [mx - 3 - k * 2, my + 2 + k, 1.5 + k * 1.6], [mx + 3 + k * 2, my + 2 + k, 1.5 + k * 1.6], [mx, my + 4 + k * 4, 1.2 + k * 2]);
    }
    foamBlob(px, circles, o.f);
    if (st.pops != null) for (let i = 0; i < 3; i += 1) { const a = st.pops - i * 3; if (a >= 0 && a < 9) bubble(px, mx - 4 + i * 4, my - 2 - a, a < 6 ? 2 : 1); }
  }
  if (st.brush === 'reach') {
    // on its way to the cup, upright in the paw
    const [cx, cy] = paw(b, 'R');
    put(px, art('brushcup', BRUSH_CUP, BRUSH_PAL), Math.round(lerp(cx - 1, CUP.x, st.reach)), Math.round(lerp(cy - 5, CUP.y - 6, st.reach)));
  }
  if (st.brush === 'hand') {
    const ba = st.brushAt || { dx: 0, dy: 0 };
    put(px, art('brushhand', BRUSH_HAND, BRUSH_PAL), mx - 1 + ba.dx, my - 1 + ba.dy);
  }
  if (st.cup === 'fetch' || st.cup === 'sip' || st.cup === 'low') {
    const [cx, cy] = paw(b, 'R');
    const a = art('cup', CUP_ROWS, CUP_PAL);
    if (st.cup === 'sip') put(px, art('cuptip', ['cc.', 'cCc', '.cC'], CUP_PAL), mx + 1, my - 1);
    else if (st.cup === 'fetch') {
      // from the sink to the paw in a little arc
      const u = clamp(st.cupT, 0, 1);
      put(px, a, Math.round(lerp(CUP.x, cx - 1, u)), Math.round(lerp(CUP.y, cy - 2, u) - Math.sin(u * Math.PI) * 3));
    } else put(px, a, cx - 1, cy - 2);
  }
  if (st.spit != null && st.spit < 6) {
    // a blob of foam arcs up into the basin
    const u = st.spit / 5;
    const x = Math.round(lerp(mx, SINK.x + 10, u)); const y = Math.round(my - Math.sin(u * Math.PI) * 6 - u * (my - (SINK.y + 22)));
    foamBlob(px, [[x, y, 1.3]]);
  }
  if (st.splash != null && st.splash >= 0 && st.splash < 6) {
    const k = st.splash; const cx = SINK.x + 10; const cy = SINK.y + 22;
    for (const [dx, dy] of k < 3 ? [[-2, -1], [2, -1], [0, -2]] : [[-3, 0], [3, 0]]) px(cx + dx, cy + dy, '#d8eef8');
  }
  if (st.gargle != null) {
    // bubbles burble up out of the mouth and pop
    for (let i = 0; i < 5; i += 1) {
      const a = (st.gargle * 2 + i * 5) % 24;
      const x = mx + Math.round(Math.sin(i * 2.1 + a * 0.4) * 2) + (i - 2);
      const y = my - 2 - Math.round(a * 0.6);
      if (a < 20) bubble(px, x, y, a < 4 ? 1 : i % 2 ? 2 : 1.5);
      else if (a < 22) for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) px(x + dx, y + dy, '#ffffff');
    }
  }
  if (st.bubble) bubble(px, st.bubble.x, st.bubble.y, st.bubble.r);
  if (st.pop) { const k = st.pop.k; for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, -3]]) px(st.pop.x + dx * (k + 1) / 2, st.pop.y + dy * (k + 1) / 2, '#ffffff'); }
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.grin != null && st.grin >= 2) {
    sparkle(px, mx + 4, my, Math.floor(st.grin / 9) % 2 === 0);
    if (st.grin > 8) sparkle(px, mx - 9, my - 9, Math.floor(st.grin / 11) % 2 === 1);
  }
};

// ---------- getting dressed ----------
// The buddy at the dresser with the shirt from its open top drawer: holds it up against itself,
// pulls it over its head and gets stuck, sleeves up and paws waving, wriggling it down. Progress:
// how far the head has got through the collar (ears out, then the eyes peeking over it); the pop
// all the way through, the shirt on, is the finish.

const DR = ROOM.at.dresser;
// the buddy's feet: on the floor in front of the dresser's left side (the top drawer is far above
// its reach, so the shirt comes out of it on a hop at the start)
const DRESS_AT = { x: DR.x - 9, y: 64 };

/** The dresser with its top drawer out and the shirt gone from it (the buddy has it): the sock still spills over. */
let dresserOpen = null;
function dresserNoShirt() {
  if (dresserOpen) return dresserOpen;
  const b = dresserArt(true);
  const shirt = new Set(['#e0546a', '#ff9a9a']);
  b.each((x, y) => { if (shirt.has(b.get(x, y))) b.set(x, y, y === 0 ? WD[5] : y <= 2 ? WD[4] : y === 4 ? WD[0] : WD[3]); });
  dresserOpen = b;
  return b;
}

// A T-shirt in the kid's own color, with a little star on its front: held up, stuck on the head, worn.
const TEE = [
  '....sSnnnSc....',
  '..ssSSSnSSScc..',
  '.ssSSSSSSSSScc.',
  'ssSSSSSSSSSSScc',
  'hhhsSSSySSSchhh',
  '...sSSyyySSc...',
  '...sSSSySSSc...',
  '...sSSSSSSSc...',
  '...hhhhhhhhh...',
];
const TEE_LAP = ['.sSSSSSSc.', 'ssSSySSSSc', '.hhhhhhhh.'];
// the shirt hanging off one side of the head, its sleeve's cuff round the neck (the head came out of a sleeve)
const SLEEVE_HANG = [
  '.......hhhhhhh',
  '......sSSSSSc.',
  '....sSSSSSSc..',
  '..sSSSSSSSc...',
  'sSSSnnSSSc....',
  'hSSSSnSSSc....',
  '..sSSySSSc....',
  '..sSSSSSSc....',
  '..hhhhhhhh....',
];
const QMARK = ['.KK.', 'K..K', '..K.', '.K..', '....', '.K..'];
const q1 = (v) => Math.round(v || 0);
// the pajama top: paler, with cream stripes instead of the star
const PJ = TEE.map((r, i) => (i % 3 === 1 ? r.replace(/[Sy]/g, 'y') : r.replace(/y/g, 'S')));
const PJ_LAP = ['.sSSSSSSc.', 'syyyyyyyc', '.hhhhhhhh.'];
function teePal(color, pj) {
  const C = rampOf(color);
  return pj ? { S: C[4], s: C[5], c: C[3], n: C[2], h: C[2], y: '#fff4c8', rib: C[2], pj: true } : { S: C[3], s: C[4], c: C[2], n: C[1], h: C[2], y: '#fff4c8', rib: C[1] };
}

// where the top of the buddy's head (ears and all) is in its 24 x 24 drawing, per species
const tops = new WeakMap();
function headTop(rig) {
  let t = tops.get(rig);
  if (t == null) {
    const buf = render(rig, pose(), 0);
    t = 24;
    for (let i = 0; i < 576 && t === 24; i += 1) { const x = i % 24; if (buf[i] && x >= 5 && x <= 18) t = (i - x) / 24; }
    tops.set(rig, t);
  }
  return t;
}

const DRESSED = {
  id: 'dressed',
  window: () => ({ x0: DR.x - 41, y0: 16 }),
  still(px, look, which) {
    if (which === 'done') dresserArt(false).blit(px, DR.x, DR.y);
    else if (which === 'work') dresserNoShirt().blit(px, DR.x, DR.y);
    // 'start': the room as it is, the shirt still in the drawer
  },
  plan: [
    [['hold', 16], ['lift', 6], ['pull', 8], ['wriggle', 40], ['gag', 44]],
    [['wriggle', 30], ['tug', 20], ['wriggle', 20], ['gag', 44]],
    [['off', 16], ['hold', 12], ['lift', 6], ['pull', 8], ['wriggle', 30], ['gag', 44]],
  ],
  gags: ['pants', 'sleeve', 'sockhop'],
};

// how far the head has got through the collar for the song's progress: 0 all covered, ears and all,
// 1 the eyes peeking over it (never through: that is the finish)
// (from the eyes just covered, the ears and the crown out, to the eyes and the nose out, the collar
// snug under them: the face shows for most of the song)
const collarFor = (rig, level) => Math.round(lerp(13, 16.4, clamp(level, 0, 1)));

DRESSED.frame = function dressedFrame(o, look) {
  const f = o.f;
  const p = pose();
  const b = { x: DRESS_AT.x, y: DRESS_AT.y, face: 1, pose: p, f };
  const level = o.phase === 'work' ? o.part : 1;
  const top = headTop(look.rig);
  const st = { b, shirt: 'held', T: collarFor(look.rig, level), H: 18, bg: 'work' };
  if (o.phase === 'finish') return dressedFinish(o, st, look);
  if (o.phase === 'quiet') return dressedQuiet(o, st);
  const { beat, lf, n } = locate(f, DRESSED.plan, DRESSED.gags, o.seed);
  alive(p, f, o.seed, { tail: 18 });
  const humming = o.phase === 'over';
  const stuck = (creep = true) => {
    // stuck: the collar creeps down the head a little as the beat goes on
    st.shirt = 'stuck';
    if (creep) st.T = Math.round(lerp(collarFor(look.rig, level - 0.2), st.T, lf / Math.max(1, n - 1)));
    p.armL.rot = 180; p.armR.rot = 180;
    p.face.eye = st.T >= 14 ? (humming ? 'happy' : 'open') : 'closed';
    // peeking out over the collar, looking about
    p.face.lookY = st.T >= 14 ? 0 : -1; p.face.lookX = st.T >= 14 ? [0, -1, 0, 1][Math.floor(f / 10) % 4] : 0;
  };
  if (beat === 'hold') {
    // holds the shirt up against itself, looking down at it, and gives it a little shake
    st.shirt = 'held'; st.held = { dx: lf % 6 < 3 ? 0 : 1, dy: lf % 6 < 3 ? 0 : -1 };
    p.armL.rot = 135; p.armR.rot = -135;
    p.face.lookY = 1; p.face.mouth = lf < 6 ? 'happy' : 'excited';
    if (humming) st.hum = true;
  } else if (beat === 'lift') {
    // up it goes, over the face
    st.shirt = 'held'; st.held = { dx: 0, dy: -Math.round(((lf + 1) / n) * (21 - top)) };
    p.armL.rot = 180; p.armR.rot = 180; p.face.eye = 'closed'; p.root.dy = lf < 3 ? -1 : 0;
  } else if (beat === 'pull') {
    // and down over the head: the hem comes down to the shoulders
    const u = (lf + 1) / n;
    st.shirt = 'stuck'; st.T = Math.round(lerp(top - 6, top - 1, u)); st.H = Math.round(lerp(top + 5, 18, u));
    p.armL.rot = 180; p.armR.rot = 180; p.body.stretch = lf < 4 ? 1 : 0; st.reach = true;
  } else if (beat === 'wriggle') {
    // stuck! wriggle, wriggle, and a hop now and then; sleeves waving
    stuck();
    const w = lf % 12;
    p.root.dx = w < 6 ? -1 : 1;
    if (w === 0 || w === 6) { p.body.stretch -= 1; p.body.widen = 1; }
    if (lf % 24 >= 18) hop(p, lf % 24 - 18, 6, 2);
    st.wave = w < 6 ? 1 : -1;
    (w < 6 ? p.footL : p.footR).dy = -1;
    p.face.mouth = 'happy';
    if (humming && lf % 24 < 12) st.hum = true;
  } else if (beat === 'tug') {
    // paws in the sleeves, hopping it down: boing, boing (a squash with each, the collar jumping)
    stuck(false);
    const k = lf % 10;
    if (k < 3) { p.body.stretch -= 1; p.body.widen = 1; st.T += 1; st.H = 19; } else if (k < 7) { p.root.dy = -Math.round(Math.sin(((k - 3) / 4) * Math.PI) * 3); st.wave = 1; } else st.wave = -1;
    p.face.mouth = 'proud';
  } else if (beat === 'off') {
    // pop! pulled back off, ears shaken out, and the shirt caught again
    if (lf < 4) { st.shirt = 'stuck'; st.H = 18 - lf * 3; st.T = st.T - lf * 3; p.armL.rot = 180; p.armR.rot = 180; p.root.dy = -lf; }
    else if (lf < 10) {
      st.shirt = 'flying'; st.fly = (lf - 4) / 5;
      p.face.eye = 'closed'; p.head.dx = lf % 2 ? 1 : -1; p.earL.rot = lf % 2 ? 30 : -30; p.earR.rot = -p.earL.rot; p.face.mouth = 'excited';
      p.armL.rot = 135; p.armR.rot = -135;
    } else { st.shirt = 'held'; st.held = { dx: 0, dy: lf < 12 ? -1 : 0 }; p.armL.rot = 135; p.armR.rot = -135; p.face.lookY = 1; p.face.mouth = 'happy'; }
  } else if (beat === 'pants') dressedPants(lf, st, look, stuck);
  else if (beat === 'sleeve') dressedSleeve(lf, st, look, stuck);
  else if (beat === 'sockhop') dressedSockHop(lf, st, look, stuck);
  // with the head most of the way through, the shirt is bunched up round the neck, the tummy bare
  if (st.shirt === 'stuck' && st.T >= 14 && st.H === 18) st.H = 19;
  // the very start: a hop by the dresser, and the shirt slides out of the drawer into the paws
  if (f < 18 && o.phase === 'work') {
    p.armL.rot = 135; p.armR.rot = -135; p.face.eye = 'open'; p.face.lookX = 1; p.face.lookY = -1; p.face.mouth = 'excited';
    if (f < 6) { st.shirt = 'none'; st.bg = 'start'; hop(p, f, 6, 3); }
    else if (f < 14) { st.shirt = 'falling'; st.fall = (f - 6) / 7; }
    else { st.shirt = 'held'; st.held = { dx: 0, dy: 0 }; p.face.lookY = 1; p.face.mouth = 'excited'; p.face.eye = 'happy'; }
  }
  return st;
};

// the shirt slipping off the head and caught on it again (the end of a gag): T from above the head down to where it was
function backOn(st, look, u) {
  st.shirt = 'stuck'; st.T = Math.round(lerp(headTop(look.rig) - 5, st.T, clamp(u, 0, 1)));
}
function dressedPants(lf, st, look, stuck) {
  const { b } = st; const p = b.pose;
  if (lf < 4) {
    // whoops, off it comes...
    stuck(false); st.H = 18 - lf * 3; st.T -= lf * 3; p.root.dy = -lf;
  } else if (lf < 12) {
    // ...down it drops, and the buddy hops in
    st.shirt = 'dropping'; st.drop = (lf - 4) / 7;
    p.armL.rot = 135; p.armR.rot = -135; p.face.lookY = 1; p.face.mouth = 'o';
    if (lf >= 8) hop(p, lf - 8, 4, 3);
  } else if (lf < 38) {
    // wearing it as pants, legs through the sleeves: a puzzled look down, a waddle, then giggles
    st.shirt = 'pants';
    const w = lf - 12;
    p.face.lookY = 1; p.face.lookX = w < 8 ? (w % 6 < 3 ? -1 : 1) : 0;
    p.armL.rot = 45; p.armR.rot = -45;
    if (w < 10) { p.face.mouth = 'o'; p.face.browUp = true; st.what = true; }
    else if (w < 18) { b.x += w % 8 < 4 ? -1 : 1; (w % 4 < 2 ? p.footL : p.footR).dy = -1; p.root.dx = w % 4 < 2 ? -1 : 1; p.face.mouth = 'happy'; }
    else { p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; p.root.dy = w % 4 < 2 ? -1 : 0; p.face.lookY = 0; }
  } else {
    // a kick: up it flies, and lands on the head again
    if (lf < 41) { st.shirt = 'flying'; st.fly = (lf - 38) / 3; p.footR.dy = -2; p.armL.rot = 135; p.armR.rot = -135; p.face.lookY = -1; }
    else { backOn(st, look, (lf - 40) / 3); p.armL.rot = 180; p.armR.rot = 180; p.face.eye = 'closed'; }
  }
}
function dressedSleeve(lf, st, look, stuck) {
  const p = st.b.pose;
  if (lf < 6) {
    // a big wriggle...
    stuck(false); p.root.dx = lf % 2 ? 1 : -1; st.wave = lf % 2 ? 1 : -1; p.body.stretch = lf % 2;
  } else if (lf < 38) {
    // POP: the head comes out of a SLEEVE, the shirt dangling off one side. Hm? A flap, a giggle.
    st.shirt = 'sleeve';
    const w = lf - 6;
    p.armL.rot = w >= 14 && w < 24 ? (w % 4 < 2 ? 90 : 135) : 45; p.armR.rot = -45;
    if (w < 3) { p.root.dy = -2; p.face.eye = 'wide'; p.face.mouth = 'o'; p.earL.rot = -30; p.earR.rot = -30; st.pop = w; }
    else if (w < 14) { p.face.lookX = -1; p.face.lookY = 1; p.face.mouth = 'o'; p.face.browUp = true; st.what = true; p.head.dx = w % 6 < 3 ? 0 : -1; }
    else if (w < 24) { p.face.eye = 'happy'; p.face.mouth = 'excited'; st.flap = w % 4 < 2; p.root.dy = w % 4 < 2 ? -1 : 0; }
    else { p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; p.root.dy = w % 4 < 2 ? -1 : 0; }
  } else { backOn(st, look, (lf - 38) / 5); p.armL.rot = 180; p.armR.rot = 180; p.face.eye = 'closed'; }
}
function dressedSockHop(lf, st, look, stuck) {
  const { b } = st; const p = b.pose;
  stuck(false);
  if (lf < 8) {
    // a sock tumbles out of the drawer; the buddy spots it
    st.sock = { k: 'fall', u: lf / 7 };
    p.face.lookX = 1; p.face.mouth = 'o';
  } else if (lf < 30) {
    // pulling it on, hopping on one foot, wobbling about
    const w = lf - 8;
    st.sock = { k: 'foot' };
    p.footR.dy = -2; p.footR.dx = 1;
    hop(p, w % 6, 6, 3);
    b.x += Math.round(Math.sin(w * 0.45) * 3);
    p.root.dx = w % 6 < 3 ? -1 : 1;
    p.face.mouth = 'proud'; p.face.brow = -0.6; st.wave = w % 6 < 3 ? 1 : -1;
  } else if (lf < 36) {
    // ...and over it goes: bump, on its bottom, feet in the air
    sit(p); p.root.dy += 1; p.footL.dy = -2; p.footR.dy = -3; p.body.widen = 1;
    st.sock = { k: 'foot' }; st.dizzy = lf - 30; p.face.eye = 'dizzy'; p.face.mouth = 'o';
  } else {
    // giggles, and kicks the sock back into the drawer
    sit(p); p.footL.dy = -1; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true;
    st.sock = lf < 39 ? { k: 'foot' } : { k: 'kick', u: (lf - 39) / 4 };
    if (lf >= 39) p.footR.dy = -3;
  }
}

function dressedQuiet(o, st) {
  const p = st.b.pose; const f = o.f; const pt = fr(o.phaseT ?? 1e9);
  alive(p, f, o.seed, { wag: 0.25, tail: 12, still: true });
  st.shirt = 'lap';
  if (pt < 14) { p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o'; st.shirt = 'held'; st.held = { dx: 0, dy: 0 }; return st; }
  // sitting by the dresser, the shirt in its lap, humming
  sit(p);
  p.body.stretch += f % 36 < 18 ? 0 : 0.6;
  p.face.eye = 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy';
  p.head.dx = f % 48 < 24 ? 0 : 1;
  st.hum = { period: 24, life: 36 };
  return st;
}

function dressedFinish(o, st, look) {
  const { b } = st; const p = b.pose; const f = fr(o.finishT);
  alive(p, f, o.seed, { still: f > 26 });
  if (f < 4) {
    // one last wriggle...
    st.shirt = 'stuck'; st.T = Math.min(15, st.T + f); p.armL.rot = 180; p.armR.rot = 180; p.root.dx = f % 2 ? 1 : -1; p.face.eye = 'closed'; p.face.mouth = 'proud';
  } else if (f < 10) {
    // POP: head through, arms through, the shirt on
    st.shirt = 'on'; st.pop = f - 4;
    p.root.dy = f < 7 ? -3 : -1; p.face.eye = 'wide'; p.face.mouth = 'o'; p.face.browUp = true; p.armL.rot = 135; p.armR.rot = -135;
    p.earL.rot = -30; p.earR.rot = -30;
  } else if (f < 18) {
    // over to the dresser, and a bump with the hip: the drawer goes shut
    st.shirt = 'on';
    const u = clamp((f - 10) / 4, 0, 1);
    b.x = Math.round(lerp(DRESS_AT.x, DR.x - 5, u)); b.y = Math.round(lerp(DRESS_AT.y, DR.y + 36, u));
    p.face.eye = 'happy'; p.face.mouth = 'excited';
    if (f < 14) (f % 2 ? p.footL : p.footR).dy = -1;
    if (f >= 14) { b.face = -1; p.root.dx = f < 16 ? 1 : 0; st.bg = 'done'; st.thunk = f - 14; }
  } else {
    st.shirt = 'on'; st.bg = 'done';
    b.x = DR.x - 5; b.y = DR.y + 36;
    tada(p, f - 18, o.seed); st.sparkles = f - 18;
  }
  return st;
}

/**
 * The shirt stuck on the head, in the drawing's own grid (rows T, the collar, to H, the hem):
 * stretched over the head and ears (their bumps show through), the collar a band where the head
 * is coming through, the sleeves out to the sides with the paws poking from the cuffs, and the
 * star on the front.
 */
function shirtStuck(px, b, buf, look, pal, st) {
  const T = st.T; const H = st.H;
  const cells = new Map();
  const set = (x, y, c) => cells.set(`${x},${y}`, [x, y, c]);
  const top = headTop(look.rig);
  // the head's own outline, one pixel out (the cloth over the ears and the crown)
  const shape = (y) => {
    let a = 99; let z = -1;
    for (let x = 4; x <= 19; x += 1) if (buf[y * 24 + x] && buf[y * 24 + x] !== 'skip') { a = Math.min(a, x); z = Math.max(z, x); }
    return z < 0 ? null : [a - 1, z + 1];
  };
  const q = Math.round; const s = b.pose;
  const oy = q(s.root.dy) - q(s.body.stretch) + q(s.head.dy); const ox = q(s.root.dx) + q(s.head.dx) + q(s.head.rot / 9);
  for (let y = T; y <= H; y += 1) {
    let span = y >= top + 4 ? [5, 18] : null;
    const sy = y + oy; // the buffer row (the drawing moves with the pose)
    const sh = sy >= 0 && sy < 24 ? shape(sy) : null;
    if (sh) { const [a, z] = [sh[0] - ox, sh[1] - ox]; span = span ? [Math.min(span[0], a), Math.max(span[1], z)] : [a, z]; }
    if (!span) continue;
    if (y === T && y < top + 4) span = [span[0] + 1, span[1] - 1];
    for (let x = span[0]; x <= span[1]; x += 1) {
      let c = x <= span[0] + 1 ? pal.s : x >= span[1] - 1 ? pal.c : pal.S;
      if (y >= H - 1) c = y === H ? pal.c : pal.h;
      else if (y === T && T >= top) c = pal.rib; // the collar, round the head
      else if (T >= 14 && y > T && y < H - 1 && (y - T) % 2 === 0 && x > span[0] + 1 && x < span[1] - 1) c = pal.c; // bunched up: folds across
      else if (pal.pj && (H - y) % 3 === 0 && c === pal.S) c = pal.y; // pajama stripes
      else if (y > T + 1) { const k = crease(x + 3, y - T, 0.55, 9); if (k < 0) c = pal.c; else if (k > 0 && c === pal.S) c = pal.s; }
      set(x, y, c);
    }
  }
  // the star on the front, low on the shirt
  const sy = Math.max(T + 2, H - 4);
  if (sy + 1 < H && !pal.pj) for (const [dx, dy] of [[0, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) if (sy + dy < H) set(12 + dx, sy + dy, pal.y);
  // sleeves out to the sides from the shoulders, a paw out of each cuff, waving: the T of a
  // T-shirt, with somebody in it
  const sl = T >= top ? T + 1 : top + 3;
  const arm = look.rig.armL.c; const fur = arm[0][1]; const pawC = arm[3][1];
  for (const side of [-1, 1]) {
    let edge = side < 0 ? 99 : -1;
    for (const [x, y] of cells.values()) if (y === sl) edge = side < 0 ? Math.min(edge, x) : Math.max(edge, x);
    if (edge === 99 || edge === -1) continue;
    const up = (st.wave || 0) * side > 0 ? 1 : 0;
    for (let i = 1; i <= 4; i += 1) {
      const lift = i >= 3 ? up : 0;
      for (let j = 0; j < 3; j += 1) set(edge + side * i, sl + j - lift, i === 4 ? pal.h : j === 0 ? pal.s : j === 2 ? pal.c : pal.S);
    }
    // the paw, out of the cuff
    const x = edge + side * 5; const y = sl - up;
    set(x, y, fur); set(x, y + 1, pawC); set(x, y + 2, fur);
    set(x + side, y + 1, pawC);
  }
  const out = (x, y) => at(b, x, y, 'root');
  drawCells(px, cells, out, { bottom: true });
}

/** Cells [x, y, c] in the drawing's grid onto the room, outlined in a darker shade of each cell's color. */
function drawCells(px, cells, out, o = {}) {
  const has = (x, y) => cells.has(`${x},${y}`);
  for (const [x, y, c] of cells.values()) { const [X, Y] = out(x, y); px(X, Y, c); }
  for (const [x, y, c] of cells.values()) {
    const e = [];
    if (!has(x, y - 1)) e.push([x, y - 1, 'top']);
    if (!has(x + 1, y)) e.push([x + 1, y, 'right']);
    if (!has(x - 1, y)) e.push([x - 1, y, 'left']);
    if (o.bottom && !has(x, y + 1)) e.push([x, y + 1, 'bottom']);
    for (const [ex, ey, side] of e) { const [X, Y] = out(ex, ey); px(X, Y, edgeOf(c, side)); }
  }
}

/** The shirt worn: the body's fur and belly in the shirt's colors, the outline and the feet as they were. */
function shirtOn(px, b, buf, pal) {
  const q = Math.round; const p = b.pose;
  const dy = q(p.root.dy); const dx = q(p.root.dx); const s = q(p.body.stretch);
  const X = Math.round(b.x) - 12; const Y = Math.round(b.y) - 23;
  for (let y = 19 - s + dy; y <= 21 + dy; y += 1) {
    for (let x = 6 + dx; x <= 17 + dx; x += 1) {
      const c = buf[y * 24 + x];
      if (!c || c === INK) continue;
      const lx = x - dx;
      const row = y - (19 - s + dy);
      let k = lx <= 7 ? pal.s : lx >= 16 ? pal.c : row === 0 ? pal.s : pal.S;
      if (y === 21 + dy) k = pal.h;
      if (pal.pj ? row === 1 && k === pal.S : lx === 12 && row === 1) k = pal.y;
      px(X + (b.face < 0 ? 23 - x : x), Y + y, k);
    }
  }
}

DRESSED.draw = function dressedDraw(px, st, look, o) {
  const { b } = st;
  const pal = teePal(look.color, o.variant === 'pajamas');
  const tee = art(`tee${pal.S}`, pal.pj ? PJ : TEE, pal);
  const buf = drawBuddy(px, look.rig, b);
  if (st.shirt === 'held') {
    // held up at the shoulders, in front of the body (the face above it)
    const [X, Y] = at(b, 12, 16, 'neck');
    put(px, tee, X - 7 + (st.held?.dx || 0) * b.face, Y + (st.held?.dy || 0));
  } else if (st.shirt === 'stuck') shirtStuck(px, b, buf, look, pal, st);
  else if (st.shirt === 'on') shirtOn(px, b, buf, pal);
  else if (st.shirt === 'lap') { const [x, y] = at(b, 12, 19, 'root'); put(px, art(`teelap${pal.S}`, pal.pj ? PJ_LAP : TEE_LAP, pal), x - 5, y); }
  else if (st.shirt === 'falling') {
    // out of the drawer, tumbling down into the paws
    const u = st.fall; const [X, Y] = at(b, 12, 16, 'neck');
    const x = Math.round(lerp(DR.x + 1, X - 7, u)); const y = Math.round(lerp(DR.y + 1, Y, u * u) - Math.sin(u * Math.PI) * 4);
    put(px, tee, x, y, Math.floor(u * 4) % 2 === 1);
  } else if (st.shirt === 'dropping') {
    // dropped: falling from the head to the floor at its feet
    const u = st.drop; const [X, Y] = at(b, 12, 16, 'neck');
    put(px, tee, X - 7, Math.round(lerp(Y - 12, b.y - 6, u * u)), Math.floor(u * 3) % 2 === 1);
  } else if (st.shirt === 'pants') {
    // worn as pants: upside down, the hem round the tummy, a foot out of each sleeve
    const [X, Y] = at(b, 12, 18, 'root');
    put(px, art(`teeup${pal.S}`, (pal.pj ? PJ : TEE).slice().reverse(), pal), X - 7, Y);
    const arm = look.rig.armL.c;
    for (const [dx, f] of [[-8, b.pose.footL], [7, b.pose.footR]]) { const fx = X + dx + (dx < 0 ? -1 : 1); const fy = Y + 5 + q1(f.dy); px(fx, fy, arm[0][1]); px(fx + (dx < 0 ? -1 : 1), fy, arm[3][1]); px(fx, fy + 1, arm[3][1]); }
  } else if (st.shirt === 'sleeve') {
    // the head out of a sleeve: its cuff round the neck, the shirt dangling off one side
    const [X, Y] = at(b, 12, 17, 'neck');
    put(px, art(`teesleeve${pal.S}`, SLEEVE_HANG, pal), b.face > 0 ? X - 11 : X - 3 + (st.flap ? 0 : 0), Y - (st.flap ? 1 : 0), b.face < 0);
  } else if (st.shirt === 'flying') {
    // tossed up off the head and caught again
    const u = st.fly; const [X, Y] = at(b, 12, 16, 'neck');
    put(px, tee, X - 7, Math.round(Y - Math.sin(u * Math.PI) * 12) - 4 * (1 - u));
  }
  if (st.pop != null && st.pop < 5) {
    // pop! little lines out from the head
    const [hx, hy] = at(b, 12, 12, 'neck'); const r = 8 + st.pop;
    for (const [dx, dy] of [[-1, -0.6], [1, -0.6], [-0.5, -1], [0.5, -1]]) { px(hx + dx * r, hy + dy * r, '#fff9db'); px(hx + dx * (r + 1), hy + dy * (r + 1), '#fff9db'); }
  }
  if (st.dizzy != null && st.dizzy < 14) {
    const [hx, hy] = at(b, 12, headTop(look.rig), 'neck'); const a = st.dizzy / 2;
    for (let i = 0; i < 2; i += 1) sparkle(px, Math.round(hx + Math.cos(a + i * Math.PI) * 7), Math.round(hy - 3 + Math.sin(a + i * Math.PI) * 2), false);
  }
  if (st.sock) {
    // the sock: out of the drawer to the floor, on the raised foot, kicked back in
    const sock = art('sock', ['.ww', '.ww', 'wwB', 'BB.'], { w: '#6ea0f0', B: '#c0dcff' });
    const [fx, fy] = at(b, b.face > 0 ? 16 : 7, 21, 'root');
    const foot = [fx + q1(b.pose.footR.dx) * b.face - 1, fy + q1(b.pose.footR.dy) - 2];
    const drawer = [DR.x + 6, DR.y + 3]; const floor = [b.x + 7, b.y - 4];
    const k = st.sock.k; const u = clamp(st.sock.u ?? 0, 0, 1);
    let x; let y;
    if (k === 'fall') { x = lerp(drawer[0], floor[0], u); y = lerp(drawer[1], floor[1], u * u) - Math.sin(u * Math.PI) * 4; }
    else if (k === 'kick') { x = lerp(foot[0], drawer[0], u); y = lerp(foot[1], drawer[1], u) - Math.sin(u * Math.PI) * 8; }
    else [x, y] = foot;
    if (k !== 'kick' || u < 1) put(px, sock, Math.round(x), Math.round(y));
  }
  if (st.what) { const [hx, hy] = at(b, 12, headTop(look.rig), 'neck'); put(px, art('what', QMARK, { K: '#3b5bdb' }, { edges: false }), hx + 7, hy - 6); }
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.thunk != null && st.thunk < 3) for (const [dx, dy] of [[1, -1], [1, 1]]) for (let i = 0; i < 2; i += 1) px(DR.x + DRESSER.w + 1 + i + st.thunk, DR.y + 7 + dy * (1 + i), '#fff9db');
  if (st.sparkles != null) {
    const [hx, hy] = at(b, 12, 19, 'root');
    [[-10, -4], [10, -9], [-2, -20]].forEach(([dx, dy], i) => { const a = st.sparkles - i * 4; if (a >= 0) sparkle(px, hx + dx, hy + dy, Math.floor((a + i * 5) / 9) % 2 === 0); });
  }
};
DRESSED.background = (st) => st.bg;

// ---------- picking up: clothes into the basket, toys into the toy box, books onto the shelf ----------
// The buddy runs back and forth between a pile and where things go, one thing at a time (carried
// over its head), and gets up to mischief on the way. The pile shrinks with the song's progress and
// what left it shows where it went (on the basket's heap, peeking out of the toy box, on the
// shelf), but the last two always stay until the finish, where the buddy takes them in one go and
// does a ta-da on the clear floor.

const TRIP = 36;
const KEEP = 2;
const leftFor = (part, n) => n - Math.floor(clamp(part, 0, 1) * (n - KEEP) + 1e-6);
const EXCL = ['K', 'K', 'K', '.', 'K'];

/** Fills in what every pick-up scene shares; S gives its window, pile, spots and target. */
function pickScene(S) {
  S.plan = [
    [['trip', TRIP], ['trip', TRIP], ['gag', 44]],
    [['trip', TRIP], ['trip2', TRIP], ['gag', 44]],
    [['trip', TRIP], ['trip', TRIP], ['gag', 44]],
  ];
  S.window = () => S.win;
  S.frame = (o, look) => pickFrame(S, o, look);
  S.draw = (px, st, look, o) => pickDraw(S, px, st, look, o);
  S.background = (st) => st.bg;
  return S;
}

function pickFrame(S, o, look) {
  const f = o.f; const p = pose();
  const n = S.items.length;
  const left = leftFor(o.phase === 'work' ? o.part : 1, n);
  const b = { x: S.P.x, y: S.P.y, face: S.side, pose: p, f };
  const st = { b, n, left, placed: n - left, carry: null, hide: 0, fx: {}, bg: 'work' };
  if (o.phase === 'finish') return pickFinish(S, o, st, look);
  if (o.phase === 'quiet') return pickQuiet(S, o, st);
  const { beat, lf } = locate(f, S.plan, S.gags, o.seed);
  alive(p, f, o.seed, { tail: 20 });
  // (always the top of the pile: what is carried is what is missing from it)
  if (beat === 'trip' || beat === 'trip2') trip(S, lf, st, beat === 'trip2' && left > 1 ? [left - 1, left - 2] : [left - 1]);
  else GAGS[beat](S, lf, st, look, left - 1);
  if (o.phase === 'over' && (beat === 'trip' || beat === 'trip2')) { st.hum = true; if (p.face.eye === 'open' && f % 24 < 8) p.face.eye = 'happy'; }
  if (f < 10 && o.phase === 'work') { hop(p, f, 10, 3); p.face.eye = 'happy'; p.face.mouth = 'excited'; st.carry = null; st.hide = 0; b.x = S.P.x; b.y = S.P.y; b.face = S.side; }
  return st;
}

const toward = (from, to) => (to.x >= from.x ? 1 : -1);
// running from a to b over frames [t0, t1): the feet going, a bob, facing the way it runs
function run(st, a, c, lf, t0, t1, o = {}) {
  const { b } = st; const p = b.pose;
  const u = clamp((lf - t0) / Math.max(1, t1 - t0 - 1), 0, 1);
  const e = o.linear ? u : ease(u);
  b.x = Math.round(lerp(a.x, c.x, e)); b.y = Math.round(lerp(a.y, c.y, e));
  b.face = toward(a, c);
  (lf % 4 < 2 ? p.footL : p.footR).dy = -1;
  p.root.dy = lf % 2 ? -1 : 0;
  p.face.mouth = 'excited';
  return u;
}
// bending down at the pile, the thing coming up into the paws
function pickUp(S, st, lf, idx) {
  const { b } = st; const p = b.pose;
  b.x = S.P.x; b.y = S.P.y; b.face = S.side;
  p.armL.rot = 45; p.armR.rot = -45; p.body.stretch -= 1; p.body.widen = 1; p.head.dy = 1; p.face.lookY = 1;
  if (lf >= 2) { st.carry = { idx, mode: 'low' }; st.hide = idx.length; }
}
// over the head, running
function carryOver(st, idx) { const p = st.b.pose; p.armL.rot = 180; p.armR.rot = 180; st.carry = { idx, mode: 'over' }; st.hide = idx.length; }
// into where it goes: tossed into the basket or the box; on the shelf, a hop to put it there
function putIn(S, st, lf, t0, idx) {
  const { b } = st; const p = b.pose;
  b.x = S.T.x; b.y = S.T.y; b.face = toward(S.P, S.T);
  const u = clamp((lf - t0) / 4, 0, 1);
  st.carry = { idx, mode: 'fly', u }; st.hide = idx.length;
  if (S.hopIn) { hop(p, lf - t0, 5, 6); p.armL.rot = 180; p.armR.rot = 180; p.face.lookY = -1; }
  else { p.armL.rot = u < 0.5 ? 180 : 135; p.armR.rot = u < 0.5 ? 180 : -135; }
  p.face.mouth = 'excited';
}

function trip(S, lf, st, idx) {
  const { b } = st; const p = b.pose;
  if (!idx.length) idx = [0];
  if (lf < 5) pickUp(S, st, lf, idx);
  else if (lf < 15) { run(st, S.P, S.T, lf, 5, 15); carryOver(st, idx); }
  else if (lf < 20) putIn(S, st, lf, 15, idx);
  else if (lf < 30) { st.hide = idx.length; run(st, S.T, S.P, lf, 20, 30); p.armL.rot = lf % 4 < 2 ? 45 : 90; p.armR.rot = lf % 4 < 2 ? -90 : -45; }
  else { st.hide = idx.length; b.face = S.side; p.face.eye = 'happy'; p.face.mouth = 'happy'; if (lf < 33) p.root.dy = -1; }
  if (S.id === 'books' && lf >= 18 && lf < 30) st.slotted = idx; // (the book just put on the shelf shows there for the trip)
}

function pickQuiet(S, o, st) {
  const { b } = st; const p = b.pose; const f = o.f; const pt = fr(o.phaseT ?? 1e9);
  b.x = S.P.x + S.side * -2; b.y = S.P.y + 2; b.face = S.side;
  alive(p, f, o.seed, { wag: 0.25, tail: 12, still: true });
  if (pt < 14) { p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o'; return st; }
  // a rest by the pile: sitting, humming (a book open in its lap, by the books)
  sit(p);
  p.body.stretch += f % 36 < 18 ? 0 : 0.6;
  p.face.eye = S.id === 'books' ? 'half' : 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy'; p.face.lookY = S.id === 'books' ? 1 : 0;
  p.head.dx = f % 48 < 24 ? 0 : 1;
  if (S.id === 'books') { st.carry = { idx: [st.left - 1], mode: 'lap' }; st.hide = 1; p.armL.rot = 45; p.armR.rot = -45; }
  st.hum = { period: 24, life: 36 };
  return st;
}

function pickFinish(S, o, st) {
  const { b } = st; const p = b.pose; const f = fr(o.finishT);
  alive(p, f, o.seed, { still: f > 26 });
  const all = [...Array(st.left).keys()].reverse();
  if (f < 5) pickUp(S, st, f, all);
  else if (f < 13) { run(st, S.P, S.T, f, 5, 13); carryOver(st, all); }
  else if (f < 18) putIn(S, st, f, 13, all);
  else {
    // everything in: the floor clear, a ta-da
    st.left = 0; st.placed = st.n; st.carry = null; st.hide = 0; st.bg = 'done';
    if (f < 23) run(st, S.T, S.M, f, 18, 23);
    else { b.x = S.M.x; b.y = S.M.y; b.face = 1; tada(p, f - 23, o.seed); st.sparkles = f - 23; }
  }
  return st;
}

// ---------- the silly beats ----------
const GAGS = {
  // clothes: a shirt flops onto its head; it wanders about blind, pulls it off, and in it goes
  hat(S, lf, st, look, i) {
    const { b } = st; const p = b.pose; const idx = ['towel'];
    // (a towel off the floor: not one of the pile)
    if (lf < 5) { pickUp(S, st, lf, idx); st.hide = 0; }
    else if (lf < 9) { carryOver(st, idx); st.hide = 0; p.root.dy = -1; st.carry.lift = (lf - 5) * 2; p.face.lookY = -1; }
    else if (lf < 31) {
      const w = lf - 9;
      st.carry = { idx, mode: 'head' }; st.hide = 0;
      b.x = S.P.x + Math.round(Math.sin(w * 0.3) * 6) * -S.side; b.face = Math.sin(w * 0.3) > 0 ? -S.side : S.side;
      p.armL.rot = 90; p.armR.rot = -90; (w % 4 < 2 ? p.footL : p.footR).dy = -1; p.root.dx = w % 6 < 3 ? -1 : 1;
      p.face.mouth = 'o';
    } else if (lf < 35) { carryOver(st, idx); st.hide = 0; b.x = S.P.x; p.face.eye = 'wide'; p.face.mouth = 'o'; p.face.browUp = true; st.fx.pop = lf - 31; }
    else if (lf < 40) { run(st, S.P, S.T, lf, 35, 40); carryOver(st, idx); st.hide = 0; p.face.eye = 'happy'; }
    else { putIn(S, st, lf, 40, idx); st.hide = 0; }
  },
  // clothes: a run, a big jump, and a SLAM DUNK
  dunk(S, lf, st, look, i) {
    const { b } = st; const p = b.pose; const idx = [i];
    if (lf < 5) pickUp(S, st, lf, idx);
    else if (lf < 13) { run(st, S.P, S.T, lf, 5, 13); carryOver(st, idx); }
    else if (lf < 22) {
      b.x = S.T.x; b.y = S.T.y; b.face = toward(S.P, S.T);
      const k = lf - 13;
      p.root.dy = -Math.round(Math.sin((k / 8) * Math.PI) * 11); p.armL.rot = 180; p.armR.rot = 180; p.earL.rot = -30; p.earR.rot = -30;
      p.face.eye = 'wide'; p.face.mouth = 'excited';
      if (k < 4) carryOver(st, idx); else { st.carry = { idx, mode: 'fly', u: clamp((k - 4) / 2, 0, 1), fast: true }; st.hide = 1; p.armL.rot = 135; p.armR.rot = 135; }
      if (k >= 6) st.fx.swish = k - 6;
    } else if (lf < 32) { b.x = S.T.x; b.y = S.T.y; st.hide = 1; tada(p, lf - 22, 1); st.fx.star = lf - 22; }
    else { st.hide = 1; run(st, S.T, S.P, lf, 32, 42); }
  },
  // clothes: too fast! skids right past, comes back a bit pink in the face
  skid(S, lf, st, look, i) {
    const { b } = st; const p = b.pose; const idx = [i];
    const d = toward(S.P, S.T); const past = { x: S.T.x + d * 15, y: S.T.y };
    if (lf < 5) pickUp(S, st, lf, idx);
    else if (lf < 12) { run(st, S.P, S.T, lf, 5, 12, { linear: true }); carryOver(st, idx); p.earL.rot = -30; p.earR.rot = -30; }
    else if (lf < 20) {
      const u = ease((lf - 12) / 7);
      b.x = Math.round(lerp(S.T.x, past.x, u)); b.y = S.T.y; b.face = d;
      carryOver(st, idx); p.root.dx = -d; p.body.stretch = -1; p.face.eye = 'wide'; p.face.mouth = 'o'; p.footL.dx = d; p.footR.dx = d;
      if (lf % 4 < 2) { p.armL.rot = 135; p.armR.rot = -45; } else { p.armL.rot = 45; p.armR.rot = -135; } st.carry = { idx, mode: 'over', lift: 2 };
      st.fx.dust = lf - 12;
    } else if (lf < 28) { b.x = Math.round(lerp(past.x, S.T.x, (lf - 20) / 7)); b.y = S.T.y; b.face = -d; carryOver(st, idx); p.face.blush = true; p.face.eye = 'happy'; (lf % 4 < 2 ? p.footL : p.footR).dy = -1; }
    else if (lf < 33) putIn(S, st, lf, 28, idx);
    else { st.hide = 1; run(st, S.T, S.P, lf, 33, 43); }
  },
  // toys, books: a tower too tall, wobbling about; the top one drops on its head. Bonk! Giggles.
  tower(S, lf, st) {
    const { b } = st; const p = b.pose;
    const idx = [...Array(Math.min(4, Math.max(1, st.left))).keys()].map((k) => st.left - 1 - k).filter((k) => k >= 0);
    if (lf < 6) pickUp(S, st, lf, idx);
    else if (lf < 26) {
      const u = run(st, S.P, { x: (S.P.x + S.T.x) / 2, y: (S.P.y + S.T.y) / 2 }, lf, 6, 26, { linear: true });
      carryOver(st, idx); st.carry.sway = Math.sin(lf * 0.5) * (0.6 + u); p.face.lookY = -1; p.face.mouth = 'proud';
      p.root.dx = st.carry.sway > 0.5 ? 1 : st.carry.sway < -0.5 ? -1 : 0;
    } else if (lf < 38) {
      // the top one tumbles off: bonk
      const mid = { x: Math.round((S.P.x + S.T.x) / 2), y: Math.round((S.P.y + S.T.y) / 2) };
      b.x = mid.x; b.y = mid.y;
      carryOver(st, idx.slice(0, -1)); st.hide = idx.length;
      st.fall = { idx: idx[idx.length - 1], k: lf - 26 };
      if (lf < 29) { p.face.eye = 'wide'; p.face.mouth = 'o'; }
      else if (lf < 33) { st.dizzy = lf - 29; p.face.eye = 'closed'; p.body.stretch = -1; p.body.widen = 1; }
      else { p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; p.root.dy = lf % 4 < 2 ? -1 : 0; }
    } else {
      const mid = { x: Math.round((S.P.x + S.T.x) / 2), y: Math.round((S.P.y + S.T.y) / 2) };
      st.fall = { idx: idx[idx.length - 1], k: 12 };
      run(st, mid, S.T, lf, 38, 40); carryOver(st, idx.slice(0, -1)); st.hide = idx.length;
      if (lf >= 40) { putIn(S, st, lf, 40, idx.slice(0, -1)); st.hide = idx.length; }
    }
  },
  // toys: steps on the toy car and rides it across like a skateboard; hops off, puts it away
  slide(S, lf, st) {
    const { b } = st; const p = b.pose;
    const start = { x: S.P.x, y: S.P.y }; const end = { x: S.T.x, y: S.T.y + 6 };
    if (lf < 4) { run(st, S.P, start, lf, 0, 4); st.car = { x: start.x, y: start.y }; p.face.lookY = 1; p.face.mouth = 'o'; }
    else if (lf < 22) {
      const u = (lf - 4) / 17;
      b.x = Math.round(lerp(start.x, end.x, u)); b.y = Math.round(lerp(start.y, end.y, u)); b.face = toward(start, end);
      st.car = { x: b.x, y: b.y }; p.root.dy = -2;
      p.armL.rot = 90; p.armR.rot = -90; p.earL.rot = -30; p.earR.rot = -30; p.face.eye = 'happy'; p.face.mouth = 'excited';
      p.root.dx = lf % 8 < 4 ? 0 : 1; p.tail.rot = 30;
      if (lf % 3 === 0) st.fx.dust = 1;
    } else if (lf < 28) { b.x = end.x; b.y = end.y; st.car = { x: end.x + 4, y: end.y }; hop(p, lf - 22, 6, 4); p.face.eye = 'happy'; p.face.mouth = 'excited'; }
    else if (lf < 33) { b.x = end.x; b.y = end.y; st.car = null; p.armL.rot = 45; p.armR.rot = -45; p.body.stretch = -1; st.carry = { idx: ['car'], mode: 'low' }; st.extraCarry = true; }
    else if (lf < 37) { run(st, end, S.T, lf, 33, 37); carryOver(st, ['car']); st.hide = 0; st.extraCarry = true; }
    else if (lf < 41) { putIn(S, st, lf, 37, ['car']); st.hide = 0; st.extraCarry = true; }
    else { st.carry = null; b.x = S.T.x; b.y = S.T.y; p.face.eye = 'happy'; }
  },
  // toys: a squeaky toy: squeak! it jumps; squeak, squeak; giggles; a hug, and in it goes
  squeak(S, lf, st) {
    const { b } = st; const p = b.pose; const idx = ['duck'];
    if (lf < 4) { pickUp(S, st, lf, idx); st.hide = 0; st.extraCarry = true; }
    else if (lf < 12) {
      st.carry = { idx, mode: 'low' }; st.extraCarry = true; st.fx.squeak = lf - 4; st.fx.excl = lf - 4;
      hop(p, lf - 4, 8, 6); p.face.eye = 'wide'; p.face.mouth = 'o'; p.earL.rot = -40; p.earR.rot = -40; p.face.browUp = true; p.armL.rot = 90; p.armR.rot = -90;
      if (lf >= 6) st.carry = { idx, mode: 'over', lift: 4 };
    } else if (lf < 22) {
      st.carry = { idx, mode: 'low' }; st.extraCarry = true; p.armL.rot = 45; p.armR.rot = -45; p.face.lookY = 1;
      if (lf % 5 < 2) { st.fx.squeak = 1; p.body.stretch = -1; p.face.eye = 'happy'; p.face.mouth = 'excited'; } else p.face.mouth = 'happy';
    } else if (lf < 30) { st.carry = { idx, mode: 'low' }; st.extraCarry = true; p.armL.rot = 45; p.armR.rot = -45; p.face.eye = 'happy'; p.face.blush = true; p.head.dx = lf % 8 < 4 ? 0 : 1; p.body.widen = 1; }
    else if (lf < 36) { run(st, S.P, S.T, lf, 30, 36); carryOver(st, idx); st.hide = 0; st.extraCarry = true; }
    else if (lf < 40) { putIn(S, st, lf, 36, idx); st.hide = 0; st.extraCarry = true; }
    else { b.x = S.T.x; b.y = S.T.y; p.face.eye = 'happy'; }
  },
  // books: sits down for a peek in a book, upside down; then remembers! and up it goes
  read(S, lf, st, look, i) {
    const { b } = st; const p = b.pose; const idx = [i];
    if (lf < 4) pickUp(S, st, lf, idx);
    else if (lf < 28) {
      b.x = S.P.x - S.side * 3; b.y = S.P.y + 1; b.face = -S.side; sit(p);
      st.carry = { idx, mode: 'lap', upside: true }; st.hide = 1; p.armL.rot = 45; p.armR.rot = -45;
      p.face.lookY = 1; p.face.eye = lf % 16 < 12 ? 'open' : 'half'; p.head.dx = (lf >> 3) % 2; p.face.mouth = lf % 12 < 6 ? 'o' : 'happy';
    } else if (lf < 33) { b.x = S.P.x - S.side * 3; b.y = S.P.y + 1; b.face = -S.side; st.fx.excl = lf - 28; hop(p, lf - 28, 5, 5); p.face.eye = 'wide'; p.face.mouth = 'o'; p.face.browUp = true; carryOver(st, idx); }
    else if (lf < 38) { run(st, { x: S.P.x - S.side * 3, y: S.P.y + 1 }, S.T, lf, 33, 38); carryOver(st, idx); }
    else if (lf < 43) putIn(S, st, lf, 38, idx);
    else { b.x = S.T.x; b.y = S.T.y; st.hide = 1; }
  },
  // books: the shelf is high! boing, boing, BOING, each hop higher, till it's on
  boing(S, lf, st, look, i) {
    const { b } = st; const p = b.pose; const idx = [i];
    if (lf < 4) pickUp(S, st, lf, idx);
    else if (lf < 10) { run(st, S.P, S.T, lf, 4, 10); carryOver(st, idx); }
    else if (lf < 34) {
      b.x = S.T.x; b.y = S.T.y; b.face = toward(S.P, S.T);
      const k = lf - 10; const j = Math.floor(k / 6); const h = [3, 5, 7, 11][j];
      hop(p, k % 6, 6, h); carryOver(st, idx); p.face.lookY = -1; p.face.mouth = j < 3 ? 'proud' : 'excited'; p.face.brow = j < 3 ? -0.6 : 0;
      if (j === 3 && k % 6 >= 3) { st.carry = { idx, mode: 'fly', u: 1 }; st.slotted = idx; p.face.eye = 'happy'; }
    } else { b.x = S.T.x; b.y = S.T.y; st.hide = 1; st.slotted = idx; tada(p, lf - 34, 1); }
  },
};

// what a carried thing looks like: its own art (a flat book for the books), or the scene's extra toys
const artOf = (S, i) => S.extra?.[i] || S.carryArt?.(i) || S.items[i].a;

function pickDraw(S, px, st, look, o) {
  const { b } = st;
  S.drawTarget(px, look, st.placed, st);
  const shown = st.left - (st.extraCarry ? 0 : st.hide);
  for (let i = 0; i < shown; i += 1) { const it = S.items[i]; put(px, art(`${S.id}${i}`, it.a[0], it.a[1]), it.x, it.y); }
  if (st.car) put(px, art(`${S.id}ccar`, ...artOf(S, 'car')), st.car.x - 3, st.car.y - 3);
  if (st.fall) {
    // the one that tumbled: off the top of the tower, onto the head, and down to the floor
    const a = art(`${S.id}c${st.fall.idx}`, ...artOf(S, st.fall.idx));
    const u = clamp(st.fall.k / 6, 0, 1); const [hx, hy] = at(b, 12, headTop(look.rig), 'neck');
    const x = Math.round(hx - a.w / 2 + u * 7 * b.face); const y = Math.round(u < 0.5 ? hy - 12 + u * 20 : lerp(hy - 2, b.y - a.h, (u - 0.5) * 2));
    put(px, a, x, y);
  }
  drawBuddy(px, look.rig, b);
  if (st.carry) {
    const c = st.carry; const arts = c.idx.map((i) => art(`${S.id}c${i}`, ...artOf(S, i)));
    const [hx, hy] = at(b, 12, headTop(look.rig), 'neck');
    if (c.mode === 'low') {
      const [lx, ly] = paw(b, 'L'); const [rx, ry] = paw(b, 'R');
      let y = Math.round(Math.max(ly, ry)) - 1;
      for (const a of arts) { y -= a.h; put(px, a, Math.round((lx + rx) / 2 - a.w / 2), y + a.h - 1); }
    } else if (c.mode === 'over') {
      let y = hy - (c.lift || 0);
      arts.forEach((a, k) => { y -= a.h; put(px, a, Math.round(hx - a.w / 2 + (c.sway || 0) * k), y); });
    } else if (c.mode === 'fly' && c.u < 1) {
      let y0 = hy;
      arts.forEach((a, k) => {
        y0 -= a.h;
        const [tx, ty] = S.dropAt(st, k);
        const u = c.u; const arc = c.fast ? 0 : Math.sin(u * Math.PI) * 6;
        put(px, a, Math.round(lerp(hx - a.w / 2, tx - a.w / 2, u)), Math.round(lerp(y0, ty - a.h, u) - arc));
      });
    } else if (c.mode === 'head') {
      // flopped over the head, down over the eyes
      const a = arts[0]; put(px, a, Math.round(hx - a.w / 2), hy + 2);
    } else if (c.mode === 'lap') {
      const [x, y] = at(b, 12, 19, 'root');
      put(px, c.upside ? art('bookopenU', BOOK_OPEN.slice().reverse(), BOOK_OPEN_PAL) : art('bookopen', BOOK_OPEN, BOOK_OPEN_PAL), x - 5, y - 2);
    }
  }
  const [hx, hy] = at(b, 12, headTop(look.rig), 'neck');
  if (st.fx.pop != null && st.fx.pop < 3) for (const [dx, dy] of [[-6, -2], [6, -2], [-4, -5], [4, -5]]) px(hx + dx, hy + dy - st.fx.pop, '#fff9db');
  if (st.fx.dust != null) for (let i = 0; i < 3; i += 1) { const a = (st.fx.dust + i * 2) % 8; if (a < 6) put(px, art(a < 3 ? 'puff' : 'puffs', a < 3 ? ['.dd.', 'dDDd', '.dd.'] : ['d.d', '.d.'], { d: '#e9e2d4', D: '#fffaf0' }), b.x - b.face * (7 + a) - 2, b.y - 3 - (a >> 1)); }
  if (st.fx.swish != null && st.fx.swish < 4) { const [tx, ty] = S.dropAt(st, 0); for (let i = 0; i < 3; i += 1) px(tx - 3 + i * 3, ty - 4 - st.fx.swish, '#fff9db'); }
  if (st.fx.star != null) { const [tx, ty] = S.dropAt(st, 0); sparkle(px, tx, ty - 6, Math.floor(st.fx.star / 5) % 2 === 0); }
  if (st.fx.squeak != null && st.fx.squeak < 4) { const [lx, ly] = paw(b, 'L'); for (const [dx, dy] of [[-4, -3], [4, -3], [-5, 0], [5, 0], [0, -5]]) px(lx + 2 + dx, ly - 3 + dy, '#fff9db'); }
  if (st.fx.excl != null) put(px, art('excl', EXCL, { K: '#e8590c' }, { edges: false }), hx + 6, hy - 7);
  if (st.dizzy != null && st.dizzy < 8) { const a = st.dizzy / 2; for (let i = 0; i < 2; i += 1) sparkle(px, Math.round(hx + Math.cos(a + i * Math.PI) * 7), Math.round(hy - 3 + Math.sin(a + i * Math.PI) * 2), false); }
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.sparkles != null) S.shine.forEach(([x, y], i) => { const a = st.sparkles - i * 4; if (a >= 0) sparkle(px, x, y, Math.floor((a + i * 5) / 9) % 2 === 0); });
}

const BOOK_OPEN = ['.wwwkwww.', 'wwwwkwwww', 'wkkwkwkkw', 'cccccccccc'];
const BOOK_OPEN_PAL = { w: '#fffaf0', k: '#b0948a', c: '#1c7ed6' };

// clothes: from a heap on the bathroom floor into the laundry basket (houseart.js draws the basket)
const BASKET = ROOM.at.basket;
const CLOTHES = pickScene({
  id: 'clothes',
  win: { x0: 250, y0: 116 },
  P: { x: 276, y: 148 }, side: -1, T: { x: 285, y: 167 }, M: { x: 277, y: 160 },
  items: [
    { a: MESS_ART.pants, x: 256, y: 138 }, { a: MESS_ART.sock3, x: 255, y: 144 }, { a: MESS_ART.shirt, x: 261, y: 139 },
    { a: MESS_ART.sock2, x: 261, y: 145 }, { a: MESS_ART.shirt2, x: 258, y: 134 }, { a: MESS_ART.sock, x: 265, y: 134 },
  ],
  spots: [[293, 145], [299, 146], [295, 142], [301, 142], [293, 140], [298, 138]],
  extra: { towel: [['ttttttttt', 'tTTTTTTTt', 'tTTTTTTTt', 'tttttttt.', 'w.w.w.w..'], { t: '#3bc9db', T: '#99e9f2', w: '#fffaf0' }] },
  dropAt: (st) => [BASKET.x + 8, BASKET.y + 4],
  drawTarget(px, look, placed) { for (let j = 0; j < placed; j += 1) { const i = this.items.length - 1 - j; const it = this.items[i]; const [x, y] = this.spots[j]; put(px, art(`clothes${i}`, it.a[0], it.a[1]), x, y); } },
  shine: [[BASKET.x + 3, BASKET.y - 4], [BASKET.x + 14, BASKET.y + 2], [262, 150]],
  gags: ['hat', 'dunk', 'skid'],
});

// floor: toys (and the odd thing that is not a toy) into a toy box; the scene brings the box
const TOYS_AT = { x: 172, y: 58 };
const block = (c, C) => [['ccc', 'cCc', 'ccc'], { c, C }];
function toyBoxArt(color) {
  const C = rampOf(color);
  return sprite(16, 11, (b) => {
    for (let y = 0; y < 11; y += 1) for (let x = 0; x < 16; x += 1) {
      let c = y === 0 ? WD[4] : y === 1 ? (x === 0 || x === 15 ? WD[3] : WD[0]) : x === 0 ? WD[3] : x === 15 ? WD[1] : WD[2];
      if (y >= 4 && y <= 6 && x > 0 && x < 15) c = y === 4 ? C[4] : C[3]; // a band in the kid's color
      if (y === 10) c = WD[1];
      b.set(x, y, c);
    }
    for (const [x, y] of [[7, 5], [8, 5]]) b.set(x, y, '#fff4c8');
  }, { ground: true });
}
const FLOOR = pickScene({
  id: 'floor',
  win: { x0: 132, y0: 40 },
  P: { x: 158, y: 90 }, side: -1, T: { x: 166, y: 72 }, M: { x: 158, y: 86 },
  items: [
    { a: MESS_ART.puzzle, x: 138, y: 84 }, { a: MESS_ART.dino, x: 147, y: 82 }, { a: block('#3e6ab0', '#6ea0f0'), x: 141, y: 79 },
    { a: MESS_ART.sock2, x: 139, y: 76 }, { a: MESS_ART.ball, x: 147, y: 75 }, { a: block('#d8443a', '#ff8a7a'), x: 137, y: 79 }, { a: MESS_ART.teddy, x: 143, y: 70 },
  ],
  // the toy car it rides and the squeaky duck: extra toys, not from the pile
  extra: { car: MESS_ART.car, duck: [['.yy.', 'yyYo', '.yy.', 'yyyy', '.yy.'], { y: '#fcc419', Y: '#3b2235', o: '#f76707' }] },
  spots: [[174, 54], [179, 55], [184, 54], [176, 52], [181, 51], [186, 53], [179, 48]],
  dropAt: () => [TOYS_AT.x + 8, TOYS_AT.y + 1],
  still(px, look) { shadow(px, TOYS_AT.x + 8, TOYS_AT.y + 11, 9, 1.4, 0.22); toyBoxArt(look.color).blit(px, TOYS_AT.x, TOYS_AT.y); },
  drawTarget(px, look, placed) {
    for (let j = 0; j < placed; j += 1) { const i = this.items.length - 1 - j; const it = this.items[i]; const [x, y] = this.spots[j]; put(px, art(`floor${i}`, it.a[0], it.a[1]), x, y); }
    // the box's front over what is in it
    const box = toyBoxArt(look.color); box.each((x, y) => { if (y >= 2) px(TOYS_AT.x + x, TOYS_AT.y + y, box.get(x, y)); });
  },
  shine: [[TOYS_AT.x + 2, TOYS_AT.y - 6], [146, 80], [TOYS_AT.x + 15, TOYS_AT.y + 4]],
  gags: ['tower', 'slide', 'squeak'],
});

// books: from two stacks on the floor back onto the shelf's bottom board (houseart.js shelfArt)
const SHELF = ROOM.at.shelf;
const BOOK_C = [['#c92a2a', '#ff8787'], ['#1971c2', '#74c0fc'], ['#2b8a3e', '#8ce99a'], ['#e67700', '#ffd43b'], ['#6741d9', '#b197fc'], ['#c2255c', '#faa2c1'], ['#0b7285', '#66d9e8'], ['#5c940d', '#c0eb75']];
const bookFlat = (k) => [['ccccCc', 'wwwwwc'], { c: BOOK_C[k][0], C: BOOK_C[k][1], w: '#fffaf0' }];
const bookUp = (k) => [['cc', 'CC', 'cc', 'cc', 'yy', 'cc', 'cc', 'cc'], { c: BOOK_C[k][0], C: BOOK_C[k][1], y: '#fff4c8' }];
const BOOKS = pickScene({
  id: 'books',
  win: { x0: 76, y0: 8 },
  P: { x: 106, y: 66 }, side: 1, T: { x: 96, y: 64 }, M: { x: 102, y: 64 },
  hopIn: true,
  items: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ a: bookFlat(k), x: k % 2 ? 121 : 114, y: 62 - Math.floor(k / 2) * 3 })),
  carryArt: (i) => bookFlat(i),
  // the shelf's bottom board: books stand there from the left
  slotX: (j) => SHELF.x + 4 + j * 3,
  dropAt(st) { return [this.slotX(st.placed) + 1, SHELF.y + 40]; },
  drawTarget(px, look, placed, st) {
    const up = (i, j) => put(px, art(`booksU${i}`, ...bookUp(i % 8)), this.slotX(j), SHELF.y + 32);
    for (let j = 0; j < placed; j += 1) up(this.items.length - 1 - j, j);
    if (st.slotted && st.placed < this.items.length) up(st.slotted[0], placed);
  },
  shine: [[SHELF.x + 6, SHELF.y + 36], [SHELF.x + 26, SHELF.y + 32], [118, 60]],
  gags: ['tower', 'read', 'boing'],
});

// ---------- the generic helper (any chore without a scene of its own) ----------
// The buddy busy in its room with a broom, in a way that says "I'm working too" whatever the job:
// sweeping back and forth, marching with the broom on its shoulder, pointing at its sticker strip
// under the wall chart. Progress is the strip: a star for each part of the song, one short of full
// until the finish, when the buddy hops up and slaps the last one on.

const CHART = ROOM.at.chart;
const STRIP = { x: CHART.x - 2, y: CHART.y + 28, n: 5 };
const BROOM_SWEEP = ['h........', '.h.......', '..h......', '...h.....', '..bbbbb..', '.bBbBbBb.', 'bbbbbbbbb'];
const BROOM_UP = ['.bbb.', 'bBbBb', 'bbbbb', '.bbb.', '..h..', '..h..', '..h..', '..h..', '..h..', '..h..', '..h..'];
const BROOM_FLAT = ['........bbbb', 'hhhhhhhhbBbB', '........bbbb'];
const BROOM_GUITAR = ['.........h', '........h.', '.......h..', '......h...', '.....h....', '.bbbh.....', 'bBbBb.....', 'bbbbb.....', '.bbb......'];
// (a painted handle, so it shows against every buddy's fur)
const BROOM_PAL = { h: '#1098ad', b: '#d9a441', B: '#f5d47a' };
const STAR = ['..Y..', '.YYY.', 'YYWYY', '.YYY.', '.Y.Y.'];
const STAR_EMPTY = ['..k..', '.k.k.', 'k...k', '.k.k.', '.k.k.'];
function stripArt() {
  return sprite(STRIP.n * 6 + 1, 8, (b) => {
    for (let y = 0; y < 8; y += 1) for (let x = 0; x < STRIP.n * 6 + 1; x += 1) b.set(x, y, y === 0 ? '#fffdf4' : y === 7 ? '#d8c8a8' : x === STRIP.n * 6 ? '#efe2c4' : '#fbf4e2');
  });
}

const GEN_X = [CHART.x - 2, CHART.x + 23]; // the sweeping goes back and forth between these (the buddy, tail and all, inside the ring's round hole)
const GEN_Y = 62;
const GENERIC_SCENE = {
  id: 'generic',
  window: () => ({ x0: CHART.x - 21, y0: 6 }),
  still(px) { stripArt().blit(px, STRIP.x, STRIP.y); },
  plan: [
    [['sweep', 40], ['march', 24], ['gag', 44]],
    [['sweep', 32], ['look', 20], ['sweep', 20], ['gag', 44]],
    [['march', 24], ['sweep', 40], ['gag', 44]],
  ],
  gags: ['guitar', 'balance', 'ride'],
  background: () => 'work',
};
const starsFor = (part) => Math.min(STRIP.n - 1, Math.floor(clamp(part, 0, 1) * (STRIP.n - 1) + 1e-6));

GENERIC_SCENE.frame = function genericFrame(o) {
  const f = o.f; const p = pose();
  const b = { x: GEN_X[0] + 6, y: GEN_Y, face: 1, pose: p, f };
  const st = { b, stars: starsFor(o.phase === 'work' ? o.part : 1), broom: 'sweep', fx: {} };
  if (o.phase === 'finish') return genericFinish(o, st);
  if (o.phase === 'quiet') return genericQuiet(o, st);
  const { beat, lf, n } = locate(f, GENERIC_SCENE.plan, GENERIC_SCENE.gags, o.seed);
  alive(p, f, o.seed, { tail: 20 });
  const humming = o.phase === 'over';
  const walk = (u) => { b.x = Math.round(lerp(GEN_X[0], GEN_X[1], u)); };
  if (beat === 'sweep') {
    // sweep, sweep: back and forth across the floor, the broom swishing, a puff of dust now and then
    const u = tri(lf, n); walk(ease(u));
    b.face = (lf % n) < n / 2 ? 1 : -1;
    p.armR.rot = -45; p.armL.rot = 45;
    st.swish = lf % 6 < 3 ? 1 : 0; if (lf % 6 === 0) st.fx.dust = 0; else if (lf % 6 < 4) st.fx.dust = lf % 6;
    (lf % 4 < 2 ? p.footL : p.footR).dy = -1; p.face.mouth = humming && lf % 12 < 6 ? 'o' : 'happy';
    if (humming) st.hum = true;
  } else if (beat === 'march') {
    // marching, the broom on its shoulder, knees up
    const u = lf / (n - 1); walk(1 - u); b.face = -1;
    st.broom = 'shoulder'; p.armR.rot = 180; p.armL.rot = lf % 8 < 4 ? 45 : -45;
    (lf % 8 < 4 ? p.footL : p.footR).dy = -2; p.root.dy = lf % 4 < 2 ? -1 : 0;
    p.face.mouth = 'proud'; p.face.brow = -0.4;
  } else if (beat === 'look') {
    // over to the chart: look, the stars so far! a point, a little hop
    b.x = STRIP.x + 14; b.face = 1; st.broom = 'lean';
    p.armR.rot = 135; p.face.lookY = -1; p.face.eye = lf > 10 ? 'happy' : 'open'; p.face.mouth = 'excited';
    if (lf >= 8 && lf < 14) hop(p, lf - 8, 6, 3);
  } else if (beat === 'guitar') {
    // the broom's a guitar: strum, strum, a head bob, notes flying
    b.x = STRIP.x + 14; b.face = 1; st.broom = 'guitar';
    p.armL.rot = 90; p.armR.rot = lf % 4 < 2 ? -45 : -90; p.head.dx = lf % 8 < 4 ? 0 : 1; p.root.dy = lf % 8 < 4 ? 0 : -1;
    p.face.eye = 'happy'; p.face.mouth = lf % 8 < 4 ? 'excited' : 'o'; p.earL.rot = lf % 8 < 4 ? 20 : -20; p.earR.rot = -p.earL.rot;
    (lf % 8 < 4 ? p.footL : p.footR).dy = -1;
    st.hum = { period: 8, life: 20 };
    if (lf >= 36) { p.armL.rot = 135; p.armR.rot = -135; st.broom = 'up'; st.upAt = 'paw'; p.face.mouth = 'excited'; }
  } else if (beat === 'balance') {
    // balancing the broom on its nose: wobble... wobble... whoops! caught it
    b.x = STRIP.x + 14; b.face = 1; st.broom = 'nose';
    const w = Math.round(Math.sin(lf * 0.45) * (lf < 28 ? 1 + lf / 14 : 0));
    st.wob = w; b.x += -w; p.armL.rot = 90; p.armR.rot = -90; p.face.lookY = -1; p.face.mouth = 'o'; p.face.eye = 'wide';
    (lf % 6 < 3 ? p.footL : p.footR).dy = -1;
    if (lf >= 28 && lf < 34) { st.broom = 'falling'; st.fallK = lf - 28; p.face.mouth = 'o'; p.face.browUp = true; p.armR.rot = -135; }
    else if (lf >= 34) { st.broom = 'sweep'; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; p.root.dy = lf % 4 < 2 ? -1 : 0; p.armR.rot = -45; p.armL.rot = 45; }
  } else if (beat === 'ride') {
    // the broom's a pony: gallop, gallop round the room
    st.broom = 'ride';
    const a = (lf / 44) * Math.PI * 2;
    b.x = Math.round(STRIP.x + 14 - Math.cos(a) * 14); b.y = GEN_Y + Math.round(Math.sin(a) * 3);
    b.face = Math.sin(a) >= 0 ? 1 : -1;
    hop(p, lf % 6, 6, 3); p.armL.rot = 45; p.armR.rot = -45; p.earL.rot = -30; p.earR.rot = -30; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.tail.rot = 30;
  }
  if (f < 10 && o.phase === 'work') { hop(p, f, 10, 3); p.face.eye = 'happy'; p.face.mouth = 'excited'; }
  return st;
};

function genericQuiet(o, st) {
  const { b } = st; const p = b.pose; const f = o.f; const pt = fr(o.phaseT ?? 1e9);
  b.x = STRIP.x + 12; b.face = 1; st.broom = 'lean';
  alive(p, f, o.seed, { wag: 0.25, tail: 12, still: true });
  if (pt < 14) { p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o'; st.broom = 'up'; st.upAt = 'paw'; return st; }
  sit(p); p.body.stretch += f % 36 < 18 ? 0 : 0.6;
  p.face.eye = 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy'; p.head.dx = f % 48 < 24 ? 0 : 1;
  st.hum = { period: 24, life: 36 };
  return st;
}

function genericFinish(o, st) {
  const { b } = st; const p = b.pose; const f = fr(o.finishT);
  alive(p, f, o.seed, { still: f > 26 });
  b.x = STRIP.x + 6 * (STRIP.n - 1) + 3; b.face = 1;
  if (f < 4) { (f % 2 ? p.footL : p.footR).dy = -1; st.broom = 'lean'; p.face.lookY = -1; }
  else if (f < 12) {
    // a big hop up, and the last star goes on: slap!
    hop(p, f - 4, 8, 10); p.armR.rot = 180; p.face.eye = 'wide'; p.face.mouth = 'excited'; st.broom = 'lean';
    if (f >= 8) { st.stars = STRIP.n; st.fx.slap = f - 8; }
  } else { st.stars = STRIP.n; st.broom = 'up'; st.upAt = 'paw'; tada(p, f - 12, o.seed); st.sparkles = f - 12; }
  return st;
}

GENERIC_SCENE.draw = function genericDraw(px, st, look, o) {
  const { b } = st;
  // the stars so far on the strip
  for (let i = 0; i < STRIP.n; i += 1) put(px, i < st.stars ? art('gstar', STAR, { Y: '#fcc419', W: '#fff9db' }) : art('gstar0', STAR_EMPTY, { k: '#d8c8a8' }, { edges: false }), STRIP.x + 1 + i * 6, STRIP.y + 1);
  if (st.broom === 'lean') put(px, art('broomup', BROOM_UP, BROOM_PAL), STRIP.x - 6, GEN_Y - 11);
  drawBuddy(px, look.rig, b);
  // riding: the broom between its legs, the bristles out behind
  if (st.broom === 'ride') { const [x, y] = at(b, 12, 20, 'root'); put(px, art('broomflat', BROOM_FLAT, BROOM_PAL), b.face > 0 ? x - 8 : x - 3, y, b.face > 0); }
  const [rx, ry] = paw(b, 'R');
  if (st.broom === 'sweep') {
    const a = art('broomsweep', BROOM_SWEEP, BROOM_PAL);
    put(px, a, b.face > 0 ? rx - 1 + (st.swish || 0) : rx - a.w + 2 - (st.swish || 0), ry - 1, b.face < 0);
  } else if (st.broom === 'shoulder') put(px, art('broomup', BROOM_UP, BROOM_PAL), rx - 2, ry - 9);
  else if (st.broom === 'up') put(px, art('broomup', BROOM_UP, BROOM_PAL), rx - 2, ry - 10);
  else if (st.broom === 'guitar') { const [x, y] = at(b, 12, 19, 'neck'); put(px, art('broomguitar', BROOM_GUITAR, BROOM_PAL), x - 6, y - 6); }
  else if (st.broom === 'nose') { const [hx, hy] = at(b, 12, headTop(look.rig), 'head'); put(px, art('broomup', BROOM_UP, BROOM_PAL), hx - 2 + (st.wob || 0), hy - 11); }
  else if (st.broom === 'falling') { const [hx, hy] = at(b, 12, headTop(look.rig), 'head'); const k = st.fallK; put(px, art('broomflat', BROOM_FLAT, BROOM_PAL), hx - 4 + k * 2, Math.round(hy - 8 + k * k * 0.5)); }
  if (st.fx.dust != null) { const [x, y] = [b.x + b.face * 9, b.y - 1]; put(px, art('gpuff', ['.dd.', 'dDDd'], { d: '#e9e2d4', D: '#fffaf0' }), x - 2 + b.face * st.fx.dust, y - 1 - (st.fx.dust >> 1)); }
  if (st.fx.slap != null && st.fx.slap < 4) { const x = STRIP.x + 1 + (STRIP.n - 1) * 6 + 2; for (const [dx, dy] of [[-4, -2], [4, -2], [-4, 4], [4, 4], [0, -4]]) px(x + dx, STRIP.y + 3 + dy, '#fff9db'); }
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.sparkles != null) [[STRIP.x - 3, STRIP.y + 2], [STRIP.x + STRIP.n * 6 + 3, STRIP.y + 6], [b.x - 10, b.y - 12]].forEach(([x, y], i) => { const a = st.sparkles - i * 4; if (a >= 0) sparkle(px, x, y, Math.floor((a + i * 5) / 9) % 2 === 0); });
};

// ---------- the shower ----------
// In the shower stall, the water on: scrubbing up a foam hairdo, singing into the shower head,
// a rinse. Progress: how sudsy it is. Finish: water off, a shake-dry, a towel round its shoulders.

const SHOWER = ROOM.at.shower;
const SH_AT = { x: SHOWER.x + 13, y: SHOWER.y + 60 }; // the buddy's feet in the tray, under the head
const DUCK_AT = { x: SHOWER.x + 18, y: SHOWER.y + 62 };
const DUCK = [['.yy.', 'yeyo', 'yyy.', 'yyyy'], { y: '#ffd23f', e: '#3b2235', o: '#f08c3a' }];
const SOAP = [['pppp', 'pPPp'], { p: '#f783ac', P: '#fcc2d7' }];
// a fluffy white towel wrapped round it, a stripe in the kid's color, one end hanging
const TOWEL_WRAP = ['TTTTTTTTTTTTTT', 'ssssssssssssss', 'TTTTTTTTTTtTTT', '..........TtT.', '..........TTT.'];
const SHOWER_SCENE = {
  id: 'shower',
  window: () => ({ x0: ROOM.W - 64, y0: 14 }),
  // the stall's duck is the scene's to move: the tray painted again where it sat
  still(px) { for (let y = 0; y < 4; y += 1) for (let x = 0; x < 4; x += 1) { const sx = 18 + x; const sy = 62 + y; px(SHOWER.x + sx, SHOWER.y + sy, (sx + sy) % 4 === 0 ? PORC[1] : PORC[3]); } },
  plan: [
    [['scrub', 36], ['sing', 30], ['gag', 44]],
    [['scrub', 30], ['rinse', 24], ['scrub', 20], ['gag', 44]],
    [['sing', 24], ['scrub', 40], ['gag', 44]],
  ],
  gags: ['hairdo', 'duck', 'slip'],
  background: () => 'work',
};
const sudsFor = (part) => 0.2 + 0.7 * clamp(part, 0, 1);

SHOWER_SCENE.frame = function showerFrame(o) {
  const f = o.f; const p = pose();
  const b = { x: SH_AT.x, y: SH_AT.y, face: -1, pose: p, f };
  const st = { b, suds: sudsFor(o.phase === 'work' ? o.part : 1), water: true, duck: 'tray', fx: {} };
  if (o.phase === 'finish') return showerFinish(o, st);
  if (o.phase === 'quiet') return showerQuiet(o, st);
  const { beat, lf } = locate(f, SHOWER_SCENE.plan, SHOWER_SCENE.gags, o.seed);
  alive(p, f, o.seed, { tail: 16 });
  const scrub = () => { p.armL.rot = lf % 6 < 3 ? 180 : 135; p.armR.rot = lf % 6 < 3 ? -135 : 180; p.face.eye = 'happy'; p.face.mouth = 'happy'; p.head.dx = lf % 6 < 3 ? 0 : 1; st.wob = lf % 6 < 3 ? 0 : 1; if (lf % 10 === 0) st.fx.bub = 0; };
  if (beat === 'scrub') { scrub(); if (o.phase === 'over') st.hum = true; }
  else if (beat === 'sing') {
    // singing into the shower head
    p.face.lookY = -1; p.face.mouth = lf % 8 < 4 ? 'o' : 'excited'; p.armR.rot = 135; p.armL.rot = lf % 12 < 6 ? 90 : 45;
    p.root.dx = lf % 12 < 6 ? 0 : 1; p.face.eye = lf % 16 < 12 ? 'happy' : 'closed'; st.hum = { period: 8, life: 22 };
  } else if (beat === 'rinse') {
    // under the water, eyes shut, the foam dripping off; a shake of the head
    p.face.eye = 'closed'; p.face.mouth = 'o'; p.face.lookY = -1; st.suds *= 0.75; st.drip = lf;
    if (lf > 16) { p.head.dx = lf % 2 ? 1 : -1; p.earL.rot = lf % 2 ? 30 : -30; p.earR.rot = -p.earL.rot; st.fx.fling = lf - 16; }
  } else if (beat === 'hairdo') {
    // the foam pushed up into a tall hairdo: proud! it wobbles... and flops over
    if (lf < 12) { p.armL.rot = 180; p.armR.rot = 180; st.tower = { h: Math.round(lf * 0.75), lean: 0 }; p.face.eye = 'happy'; }
    else if (lf < 26) { st.tower = { h: 9, lean: Math.round(Math.sin(lf * 0.5)) }; p.armL.rot = 135; p.armR.rot = -135; p.face.eye = 'happy'; p.face.mouth = 'proud'; p.face.blush = true; p.face.lookY = -1; }
    else if (lf < 32) { st.tower = { h: 9 - (lf - 26), lean: (lf - 25) * 2 }; p.face.eye = 'wide'; p.face.mouth = 'o'; }
    else { st.tower = { h: 3, lean: 7 }; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.root.dy = lf % 4 < 2 ? -1 : 0; }
  } else if (beat === 'duck') {
    // the rubber duck: squeak! a jump; then it rides on top of the foam
    if (lf < 6) { p.armL.rot = 45; p.armR.rot = -45; p.body.stretch = -1; p.face.lookY = 1; b.x = SH_AT.x + 2; if (lf >= 3) st.duck = 'paw'; }
    else if (lf < 14) { st.duck = 'paw'; st.fx.squeak = lf - 6; st.fx.excl = lf - 6; hop(p, lf - 6, 8, 5); p.face.eye = 'wide'; p.face.mouth = 'o'; p.earL.rot = -40; p.earR.rot = -40; p.armL.rot = 90; p.armR.rot = -90; }
    else if (lf < 32) { st.duck = lf < 17 ? 'paw' : 'head'; p.armL.rot = lf < 17 ? 180 : 45; p.armR.rot = lf < 17 ? 180 : -45; p.face.lookY = -1; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = lf > 20; st.duckWob = lf % 6 < 3 ? 0 : 1; }
    else { st.duck = 'hop'; st.duckK = (lf - 32) / 8; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.root.dy = lf % 4 < 2 ? -1 : 0; }
  } else if (beat === 'slip') {
    // a step on the soap: whoa, whoa! arms going round; a grab at the curtain; phew
    if (lf < 6) { scrub(); st.soap = { x: SH_AT.x + 2, y: SH_AT.y - 1 }; }
    else if (lf < 22) {
      const k = lf - 6;
      b.x = SH_AT.x + Math.round(Math.sin(k * 0.8) * 3); p.footL.dx = -1 - (k % 4 < 2 ? 1 : 0); p.footR.dx = 1 + (k % 4 < 2 ? 0 : 1); p.footR.dy = k % 4 < 2 ? -2 : 0;
      p.armL.rot = k % 4 < 2 ? 135 : 45; p.armR.rot = k % 4 < 2 ? -45 : -135; p.face.eye = 'wide'; p.face.mouth = 'o'; p.earL.rot = -30; p.earR.rot = -30;
      st.soap = { x: Math.round(SH_AT.x + 2 - k * 1.1), y: SH_AT.y - 1 };
    } else if (lf < 30) { b.x = SH_AT.x - 2; p.armL.rot = 90; p.armR.rot = -45; p.face.eye = 'wide'; p.face.browUp = true; st.soap = { x: SH_AT.x - 15, y: SH_AT.y - 1 }; }
    else { st.soap = { x: SH_AT.x - 15, y: SH_AT.y - 1 }; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; p.root.dy = lf % 4 < 2 ? -1 : 0; }
  }
  if (f < 10 && o.phase === 'work') { hop(p, f, 10, 3); p.face.eye = 'happy'; p.face.mouth = 'excited'; }
  return st;
};

function showerQuiet(o, st) {
  const { b } = st; const p = b.pose; const f = o.f; const pt = fr(o.phaseT ?? 1e9);
  st.water = false; st.duck = 'lap';
  alive(p, f, o.seed, { wag: 0.25, tail: 12, still: true });
  if (pt < 14) { p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o'; st.duck = 'tray'; return st; }
  // sitting in the tray with the duck, humming
  sit(p); p.body.stretch += f % 36 < 18 ? 0 : 0.6; p.armL.rot = 45; p.armR.rot = -45;
  p.face.eye = 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy'; p.head.dx = f % 48 < 24 ? 0 : 1;
  st.hum = { period: 24, life: 36 };
  return st;
}

function showerFinish(o, st) {
  const { b } = st; const p = b.pose; const f = fr(o.finishT);
  alive(p, f, o.seed, { still: f > 26 });
  if (f < 8) { st.suds *= 1 - f / 8; st.drip = f; p.face.eye = 'closed'; p.face.mouth = 'o'; p.face.lookY = -1; st.water = f < 5; }
  else if (f < 16) {
    // water off: a big shake, drops flying
    st.water = false; st.suds = 0; p.root.dx = f % 2 ? 1 : -1; p.head.dx = f % 2 ? -1 : 1; p.earL.rot = f % 2 ? 30 : -30; p.earR.rot = -p.earL.rot; p.face.eye = 'closed'; p.face.mouth = 'excited'; st.fx.fling = f - 8; p.tail.rot = f % 2 ? 30 : -30;
  } else { st.water = false; st.suds = 0; st.towel = true; tada(p, f - 16, o.seed); st.sparkles = f - 16; }
  return st;
}

SHOWER_SCENE.draw = function showerDraw(px, st, look, o) {
  const { b } = st; const f = o.f;
  if (st.water) for (let k = 0; k < 7; k += 1) { const x = SHOWER.x + 10 + ((k * 3) % 8); const y = SHOWER.y + 16 + ((f * 4 + k * 13) % 48); px(x, y, '#9ad8ff'); px(x, y + 1, 'rgba(154,216,255,0.5)'); }
  if (st.duck === 'tray') put(px, art('duck', ...DUCK), DUCK_AT.x, DUCK_AT.y);
  if (st.soap) put(px, art('soap', ...SOAP), st.soap.x, st.soap.y);
  drawBuddy(px, look.rig, b);
  const [hx, hy] = at(b, 12, headTop(look.rig), 'head');
  // the suds: a foam hairdo, more as it goes, and a few puffs on the body
  const s = st.suds;
  if (s > 0.05) {
    const w = st.wob || 0; const c = [[hx + w, hy, 1.5 + 2 * s], [hx - 3, hy + 1, 1 + 1.5 * s], [hx + 3 + w, hy + 1, 1 + 1.5 * s]];
    if (st.tower) for (let i = 1; i <= st.tower.h; i += 2) c.push([hx + Math.round((st.tower.lean * i) / 9), hy - i, 2.2 - i * 0.08]);
    if (s > 0.45) { const [bx, by] = at(b, 12, 20, 'root'); c.push([bx - 4, by, 1.2], [bx + 4, by + 1, 1]); }
    foamBlob(px, c, f);
  }
  if (st.drip != null) for (let i = 0; i < 3; i += 1) { const a = (st.drip * 2 + i * 5) % 12; px(hx - 4 + i * 4, hy + 4 + a, '#ffffff'); }
  if (st.fx.bub != null || (st.water && s > 0.3)) for (let i = 0; i < 2; i += 1) { const a = (f + i * 11) % 22; if (a < 16) bubble(px, hx - 6 + i * 12 + Math.round(Math.sin(a / 3)), hy - 2 - a, a < 5 ? 1 : 1.5); }
  if (st.fx.fling != null) { const k = st.fx.fling; for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2 + k; px(Math.round(hx + Math.cos(a) * (6 + k)), Math.round(hy + 6 + Math.sin(a) * (4 + k / 2)), '#9ad8ff'); } }
  if (st.duck === 'paw') { const [x, y] = paw(b, 'L'); put(px, art('duck', ...DUCK), x - 2, y - 3); }
  else if (st.duck === 'head') put(px, art('duck', ...DUCK), hx - 2 + (st.duckWob || 0), hy - 6 - (st.tower?.h || 0));
  else if (st.duck === 'hop') { const u = clamp(st.duckK, 0, 1); put(px, art('duck', ...DUCK), Math.round(lerp(hx - 2, DUCK_AT.x, u)), Math.round(lerp(hy - 6, DUCK_AT.y, u) - Math.sin(u * Math.PI) * 6)); }
  else if (st.duck === 'lap') { const [x, y] = at(b, 12, 19, 'root'); put(px, art('duck', ...DUCK), x - 2, y - 2); }
  if (st.fx.squeak != null && st.fx.squeak < 4) { const [lx, ly] = paw(b, 'L'); for (const [dx, dy] of [[-4, -3], [4, -3], [-5, 0], [5, 0]]) px(lx + dx, ly - 3 + dy, '#fff9db'); }
  if (st.fx.excl != null) put(px, art('excl', EXCL, { K: '#e8590c' }, { edges: false }), hx + 6, hy - 7);
  if (st.towel) { const xs = [at(b, 5, 19, 'neck')[0], at(b, 18, 19, 'neck')[0]]; put(px, art(`towelwrap${look.color}`, TOWEL_WRAP, { T: '#fffaf0', t: '#dee2e6', s: look.color }), Math.min(...xs), at(b, 5, 19, 'neck')[1], b.face < 0); }
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.sparkles != null) [[hx - 9, hy + 2], [hx + 9, hy - 2], [hx + 1, hy - 9]].forEach(([x, y], i) => { const a = st.sparkles - i * 4; if (a >= 0) sparkle(px, x, y, Math.floor((a + i * 5) / 9) % 2 === 0); });
};

// ---------- vacuuming ----------
// A round canister vacuum in the kid's color waits at the back of the floor, its hose running to
// the wand in the buddy's paw: vroom, back and forth. A little too strong for the buddy.
// Progress: the dust bunnies and specks go; the last two bunnies wait for the finish.

const VAC_FLOOR = { x0: 132, y0: 40 };
const BUNNY = [['.gg.', 'gGgg', '.gg.'], { g: '#a59aa8', G: '#d6cfd8' }];
// the first two are the last left: the finish zooms over them
const BUNNIES = [[155, 91], [174, 90], [140, 81], [184, 79], [160, 97], [146, 70]];
const SPECKS = [[146, 86], [168, 84], [158, 94], [178, 70], [141, 88], [186, 88], [152, 78], [170, 78], [180, 95], [155, 99]];
const CAN = { x: 164, y: 67 }; // where the canister waits (its bottom middle)
const CAN_ROWS = ['...hhh....', '..BBBBB...', '.BWWBBBB..', 'BBWBBBBBbs', 'BBBBBBBBbs', 'BBBBBBBBb.', '.bbbbbbb..', '.kk...kk..'];
const canPal = (color) => { const C = rampOf(color); return { h: '#5c5470', B: C[3], b: C[2], W: C[5], s: '#5c5470', k: '#2a1838' }; };
const NOZZLE = [['nnnnnn', 'kKkKkK'], { n: '#5c5470', k: '#2a1838', K: '#8f86a0' }];
const HOSE = '#4c4766';
const WAND = '#6f6a85';
const VAC_HOME = { x: 148, y: 90 };
const VAC_X = [148, 176];
const VACUUM_SCENE = {
  id: 'vacuum',
  window: () => VAC_FLOOR,
  plan: [
    [['push', 40], ['around', 28], ['gag', 44]],
    [['push', 32], ['push', 32], ['gag', 44]],
    [['around', 28], ['push', 40], ['gag', 44]],
  ],
  gags: ['drag', 'tail', 'pony'],
  background: () => 'work',
};
function vline(px, x0, y0, x1, y1, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i += 1) px(Math.round(lerp(x0, x1, i / n)), Math.round(lerp(y0, y1, i / n)), c);
}

VACUUM_SCENE.frame = function vacuumFrame(o) {
  const f = o.f; const p = pose();
  const b = { x: VAC_HOME.x, y: VAC_HOME.y, face: 1, pose: p, f };
  const part = o.phase === 'work' ? o.part : 1;
  const st = { b, bunnies: leftFor(part, BUNNIES.length), gone: [], specks: Math.max(3, Math.round(SPECKS.length * (1 - part))), can: { x: CAN.x, y: CAN.y }, on: true, wand: 'push', fx: {} };
  if (o.phase === 'finish') return vacuumFinish(o, st);
  if (o.phase === 'quiet') return vacuumQuiet(o, st);
  const { beat, lf, n } = locate(f, VACUUM_SCENE.plan, VACUUM_SCENE.gags, o.seed);
  alive(p, f, o.seed, { tail: 18 });
  const push = () => { p.armR.rot = -90; p.armL.rot = -45; (lf % 4 < 2 ? p.footL : p.footR).dy = -1; p.face.mouth = 'happy'; st.suck = true; };
  if (beat === 'push') {
    // vroom, vroom: back and forth across the floor
    const u = tri(lf, n); b.x = Math.round(lerp(VAC_X[0], VAC_X[1], ease(u))); b.face = lf % n < n / 2 ? 1 : -1;
    push(); if (o.phase === 'over') { st.hum = true; p.face.eye = 'happy'; }
  } else if (beat === 'around') {
    // a loop round the floor, the hose trailing
    const a = (lf / n) * Math.PI * 2; b.x = Math.round(162 - Math.cos(a) * 14); b.y = Math.round(VAC_HOME.y - Math.sin(a) * 5); b.face = Math.sin(a) >= 0 ? 1 : -1;
    push(); p.face.eye = 'happy';
  } else if (beat === 'drag') {
    // too strong! the wand zooms off with the buddy hanging on, feet flying; a bump; dizzy; back again
    if (lf < 6) { push(); st.shake = true; p.face.eye = lf < 3 ? 'open' : 'wide'; p.face.mouth = 'o'; }
    else if (lf < 22) {
      const u = (lf - 6) / 15; b.x = Math.round(lerp(VAC_HOME.x, 180, u)); st.can.x = CAN.x + Math.round(u * 6);
      p.armR.rot = -90; p.armL.rot = -90; p.root.dy = -2; p.footL.dy = -2; p.footR.dy = -1; p.footL.dx = -2;
      p.earL.rot = -40; p.earR.rot = -40; p.face.eye = 'wide'; p.face.mouth = 'o'; p.tail.rot = 30; st.fx.zoom = lf; st.suck = true; st.shake = true;
    } else if (lf < 30) { b.x = 180; st.can.x = CAN.x + 6; p.root.dx = 1; p.body.stretch = -1; p.body.widen = 1; st.dizzy = lf - 22; p.face.eye = 'dizzy'; p.armR.rot = -45; p.armL.rot = -45; st.on = false; }
    else {
      const u = (lf - 30) / 13; b.x = Math.round(lerp(180, VAC_HOME.x, u)); b.face = -1; st.can.x = CAN.x + Math.round(6 * (1 - u));
      push(); st.dizzy = lf - 22; p.face.eye = lf < 34 ? 'dizzy' : 'happy'; p.face.mouth = 'excited'; p.face.blush = true;
    }
  } else if (beat === 'tail') {
    // a look back... the wand swung round, and it's got the tip of its own tail! tug, tug, POP
    if (lf < 8) { b.x = VAC_HOME.x + lf; push(); }
    else if (lf < 12) { b.x = VAC_HOME.x + 8; st.wand = 'back'; p.armL.rot = 45; p.face.lookX = -1; p.face.mouth = 'happy'; }
    else if (lf < 28) {
      b.x = VAC_HOME.x + 8; st.wand = 'back'; st.onTail = true; p.armL.rot = 45; p.armR.rot = -90; p.root.dx = lf % 4 < 2 ? 0 : 1;
      (lf % 4 < 2 ? p.footL : p.footR).dy = -1; p.face.eye = 'wide'; p.face.mouth = 'o'; p.face.browUp = true; p.face.lookX = -1; st.fx.excl = lf - 12; st.shake = true;
    } else if (lf < 32) { b.x = VAC_HOME.x + 9; st.wand = 'back'; p.armL.rot = 45; hop(p, lf - 28, 4, 3); st.fx.pop = lf - 28; p.face.eye = 'wide'; p.face.mouth = 'excited'; }
    else {
      const u = (lf - 32) / 11; b.x = Math.round(lerp(VAC_HOME.x + 9, VAC_HOME.x, u)); b.face = -1; push();
      p.tail.rot = Math.sin(lf * 2) * 30; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true;
    }
  } else if (beat === 'pony') {
    // up on the canister and riding it like a pony, the wand twirling overhead: yee-haw!
    const top = (cx, cy, d = 1) => [cx - d * 4, cy - 5];
    if (lf < 5) {
      const u = lf / 4; const [tx, ty] = top(CAN.x, CAN.y); b.x = Math.round(lerp(VAC_HOME.x, tx, u)); b.y = Math.round(lerp(VAC_HOME.y, ty, u) - Math.sin(u * Math.PI) * 6);
      p.armR.rot = 180; p.armL.rot = 90; p.face.eye = 'happy'; p.face.mouth = 'excited'; st.wand = 'lasso'; st.suck = false;
    } else if (lf < 39) {
      const a = ((lf - 5) / 34) * Math.PI * 2;
      st.can.x = CAN.x + Math.round(Math.sin(a) * 13); st.can.y = CAN.y + Math.round((1 - Math.cos(a)) * 5); st.canFace = Math.cos(a) >= 0 ? 1 : -1;
      [b.x, b.y] = top(st.can.x, st.can.y, st.canFace); b.face = st.canFace; st.riding = true;
      sit(p); hop(p, lf % 6, 6, 2); p.armR.rot = 180; p.armL.rot = 45; p.earL.rot = -30; p.earR.rot = -30;
      p.face.eye = 'happy'; p.face.mouth = 'excited'; p.tail.rot = 30; st.wand = 'lasso';
    } else {
      const u = (lf - 39) / 4; const [tx, ty] = top(CAN.x, CAN.y); b.x = Math.round(lerp(tx, VAC_HOME.x, u)); b.y = Math.round(lerp(ty, VAC_HOME.y, u) - Math.sin(u * Math.PI) * 5);
      p.armL.rot = 135; p.armR.rot = -135; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; st.wand = 'push';
    }
  }
  if (f < 10 && o.phase === 'work') { hop(p, f, 10, 3); p.face.eye = 'happy'; p.face.mouth = 'excited'; st.suck = false; }
  return st;
};
function vacuumQuiet(o, st) {
  const { b } = st; const p = b.pose; const f = o.f; const pt = fr(o.phaseT ?? 1e9);
  st.on = false; b.x = CAN.x - 9; b.y = CAN.y + 6; b.face = 1; st.wand = 'down';
  alive(p, f, o.seed, { wag: 0.25, tail: 12, still: true });
  if (pt < 14) { p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o'; return st; }
  // a sit by the canister, humming
  sit(p); p.body.stretch += f % 36 < 18 ? 0 : 0.6; p.face.eye = 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy'; p.head.dx = f % 48 < 24 ? 0 : 1;
  st.hum = { period: 24, life: 36 };
  return st;
}
function vacuumFinish(o, st) {
  const { b } = st; const p = b.pose; const f = fr(o.finishT);
  alive(p, f, o.seed, { still: f > 26 });
  if (f < 14) {
    // zoom! over the last two bunnies: gone
    b.x = Math.round(lerp(143, 184, f / 13)); b.y = 92; b.face = 1;
    p.armR.rot = -90; p.armL.rot = -45; (f % 4 < 2 ? p.footL : p.footR).dy = -1; p.face.eye = 'happy'; p.face.mouth = 'excited'; st.suck = true; st.fx.zoom = f;
    const tip = b.x + 13; st.gone = [tip >= BUNNIES[0][0] + 2, tip >= BUNNIES[1][0] + 2]; st.specks = 0;
  } else { st.bunnies = 0; st.specks = 0; st.on = false; st.wand = 'down'; b.x = 150; b.y = 90; b.face = 1; tada(p, f - 14, o.seed); st.sparkles = f - 14; }
  return st;
}
VACUUM_SCENE.draw = function vacuumDraw(px, st, look, o) {
  const { b } = st; const f = o.f;
  for (let i = 0; i < st.specks; i += 1) px(SPECKS[i][0], SPECKS[i][1], '#9a8f9c');
  for (let i = 0; i < st.bunnies; i += 1) if (!st.gone[i]) put(px, art('bunny', ...BUNNY), BUNNIES[i][0], BUNNIES[i][1]);
  // where the wand is: in a paw (pushing, swung back, twirling) or down on the floor
  let hand; let tip;
  if (st.wand === 'down') { hand = [b.x + b.face * 6, b.y + 1]; tip = [b.x + b.face * 11, b.y + 1]; }
  else if (st.wand === 'back') { hand = paw(b, 'L'); const [tx, ty] = at(b, 2, 17, 'root'); tip = st.onTail ? [tx - b.face * 1, ty - 1] : [hand[0] - b.face * 4, hand[1] - 1]; }
  else if (st.wand === 'lasso') { hand = paw(b, 'R'); const a = f * 0.9; tip = [Math.round(hand[0] + Math.cos(a) * 6), Math.round(hand[1] - 3 + Math.sin(a) * 2)]; }
  else { hand = paw(b, 'R'); tip = [hand[0] + b.face * 4, hand[1] + 3]; }
  // the canister, facing the buddy, its motor going (a little bob); the hose along the floor to the wand
  const cx = st.can.x + (st.shake ? f % 2 : 0); const cy = st.can.y - (st.on && f % 6 < 3 ? 1 : 0);
  const cf = st.canFace ?? (hand[0] < cx ? -1 : 1);
  const sock = [cf > 0 ? cx + 4 : cx - 5, cy - 4];
  const ctl = [(sock[0] + hand[0]) / 2, Math.max(sock[1], hand[1]) + (st.riding ? 2 : 6)];
  const steps = 2 * Math.ceil(Math.hypot(ctl[0] - sock[0], ctl[1] - sock[1]) + Math.hypot(hand[0] - ctl[0], hand[1] - ctl[1])) + 1;   // no gaps however far the canister is
  for (let i = 0; i <= steps; i += 1) { const t = i / steps; const u = 1 - t; px(Math.round(u * u * sock[0] + 2 * u * t * ctl[0] + t * t * hand[0]), Math.round(u * u * sock[1] + 2 * u * t * ctl[1] + t * t * hand[1]), HOSE); }
  const can = () => put(px, art(`can${look.color}`, CAN_ROWS, canPal(look.color)), cx - 5, cy - 7, cf < 0);
  const front = b.y >= st.can.y || st.riding;
  if (front) can();
  drawBuddy(px, look.rig, b);
  if (!front) can();
  // the wand and its nozzle
  vline(px, hand[0], hand[1], tip[0], tip[1], WAND);
  if (st.wand === 'lasso') { px(tip[0], tip[1], '#2a1838'); px(tip[0] + 1, tip[1], '#2a1838'); px(tip[0], tip[1] + 1, '#5c5470'); }
  else {
    const nf = st.wand === 'back' ? -b.face : b.face;
    put(px, art('nozzle', ...NOZZLE), st.onTail ? tip[0] - 3 : nf > 0 ? tip[0] - 1 : tip[0] - 4, tip[1], nf < 0);
    if (st.onTail && st.on) for (const [dx, dy] of [[-5, -1], [4, -1], [-4, 3], [3, 3]]) if ((f + dx) % 4 < 2) px(tip[0] + dx, tip[1] + dy, '#fff9db');
    if (st.suck && st.on) for (let i = 0; i < 3; i += 1) { const a = (f * 2 + i * 3) % 8; px(tip[0] + nf * (12 - a), tip[1] + (i % 2), '#b8adb9'); }
  }
  if (st.fx.zoom != null) for (let i = 0; i < 3; i += 1) px(b.x - b.face * (9 + i * 2 + (f % 2)), b.y - 8 + i * 3, '#fff9db');
  const [hx, hy] = at(b, 12, headTop(look.rig), 'head');
  if (st.fx.excl != null) put(px, art('excl', EXCL, { K: '#e8590c' }, { edges: false }), hx - b.face * 8, hy - 6);
  if (st.fx.pop != null) { const [tx, ty] = at(b, 2, 17, 'root'); for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [0, -3]]) px(tx + Math.round(dx * (1 + st.fx.pop / 2)), ty + Math.round(dy * (1 + st.fx.pop / 2)), '#fff9db'); }
  if (st.dizzy != null && st.dizzy < 14) { const a = st.dizzy / 2; for (let i = 0; i < 2; i += 1) sparkle(px, Math.round(hx + Math.cos(a + i * Math.PI) * 7), Math.round(hy - 3 + Math.sin(a + i * Math.PI) * 2), false); }
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.sparkles != null) [[BUNNIES[0][0] + 2, BUNNIES[0][1]], [BUNNIES[1][0] + 2, BUNNIES[1][1] - 2], [BUNNIES[4][0] + 2, BUNNIES[4][1] - 3]].forEach(([x, y], i) => { const a = st.sparkles - i * 4; if (a >= 0) sparkle(px, x, y, Math.floor((a + i * 5) / 9) % 2 === 0); });
};

// ---------- dusting ----------
// A feather duster on the shelf (houseart.js shelfArt: compartments at rows 3-13, 16-26, 29-39, its
// boards under them), grey fuzz on the boards and cobwebs in the corners going as the song goes;
// the last of it, up in the middle compartment, waits for the finish and two big hops.

// k: fuzz (a grey heap on a board; x, y its left end, on the board) or web (a corner cobweb; x, y the corner, d its side)
const DUST = [
  { k: 'web', x: SHELF.x + 3, y: SHELF.y + 16, d: 1 },
  { k: 'fuzz', x: SHELF.x + 19, y: SHELF.y + 26 },
  { k: 'fuzz', x: SHELF.x + 4, y: SHELF.y + 39 },
  { k: 'web', x: SHELF.x + 30, y: SHELF.y + 29, d: -1 },
  { k: 'fuzz', x: SHELF.x + 13, y: SHELF.y + 39 },
  { k: 'fuzz', x: SHELF.x + 22, y: SHELF.y + 39 },
];
// a corner web: threads out from the corner and two rings across them
const WEB = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 1], [2, 2], [3, 3], [2, 1], [1, 2], [4, 1], [4, 2], [3, 4], [2, 4], [1, 4]];
const DUSTER = [['.pPp.', 'pPpPp', '.pPp.', '..h..', '..h..', '..h..', '..h..'], { p: '#e64980', P: '#faa2c1', h: '#8a5530' }];
const DUST_X = [SHELF.x + 4, SHELF.x + 26];
const DUST_Y = 58; // right in front of the shelf: the bottom compartment is in reach
const DUST_SCENE = {
  id: 'dust',
  window: () => ({ x0: 72, y0: 8 }),
  plan: [
    [['swish', 36], ['hop', 28], ['gag', 44]],
    [['swish', 30], ['swish', 30], ['gag', 44]],
    [['hop', 28], ['swish', 36], ['gag', 44]],
  ],
  gags: ['sneeze', 'tickle', 'spin'],
  background: () => 'work',
};
const DUST_MID = SHELF.x + 15;
DUST_SCENE.frame = function dustFrame(o) {
  const f = o.f; const p = pose();
  const b = { x: DUST_MID, y: DUST_Y, face: 1, pose: p, f };
  const st = { b, dust: leftFor(o.phase === 'work' ? o.part : 1, DUST.length), duster: 'up', fx: {} };
  if (o.phase === 'finish') return dustFinish(o, st);
  if (o.phase === 'quiet') return dustQuiet(o, st);
  const { beat, lf, n } = locate(f, DUST_SCENE.plan, DUST_SCENE.gags, o.seed);
  alive(p, f, o.seed, { tail: 18 });
  if (beat === 'swish') {
    // along the bottom compartment, swish swish, a puff now and then
    const u = tri(lf, n); b.x = Math.round(lerp(DUST_X[0], DUST_X[1], ease(u))); b.face = lf % n < n / 2 ? 1 : -1;
    p.armR.rot = lf % 6 < 3 ? -135 : -90; p.armL.rot = 45; st.swish = lf % 4 < 2 ? -1 : 1; p.face.lookY = -1; p.face.mouth = 'happy';
    (lf % 4 < 2 ? p.footL : p.footR).dy = -1; if (lf % 8 < 3) st.fx.puff = lf % 8;
    if (o.phase === 'over') { st.hum = true; p.face.eye = 'happy'; }
  } else if (beat === 'hop') {
    // up to the middle compartment: hop, swish, hop, along and back
    const u = tri(lf, n); b.x = Math.round(lerp(DUST_MID - 8, DUST_MID + 8, u)); b.face = lf % n < n / 2 ? 1 : -1;
    hop(p, lf % 7, 7, 10); p.armR.rot = 180; p.armL.rot = 135; st.swish = lf % 4 < 2 ? -1 : 1; p.face.lookY = -1; p.face.mouth = 'excited';
    if (lf % 7 === 3) st.fx.puff = 0;
  } else if (beat === 'sneeze') {
    // a puff of dust in its face: ah... ah... AH-CHOO! (the dust blown right off) a sniff, a giggle
    b.x = DUST_MID; b.face = 1; p.armR.rot = -135;
    if (lf < 6) { st.swish = lf % 4 < 2 ? -1 : 1; p.face.lookY = -1; }
    else if (lf < 20) { st.cloud = { k: lf - 6 }; p.face.eye = lf < 12 ? 'half' : 'closed'; p.face.mouth = 'o'; p.head.dy = -1; p.body.stretch = 1; p.face.browUp = true; p.armR.rot = -90; }
    else if (lf < 26) { st.cloud = { k: 14, blow: lf - 20 }; b.x = DUST_MID - (lf < 22 ? 2 : 3); p.root.dy = lf < 23 ? -2 : 0; p.body.stretch = -1; p.body.widen = 1; p.face.eye = 'closed'; p.face.mouth = 'excited'; p.earL.rot = 40; p.earR.rot = 40; st.fx.choo = lf - 20; }
    else if (lf < 34) { p.armL.rot = 135; p.face.eye = 'half'; p.face.mouth = 'happy'; p.head.dx = lf % 4 < 2 ? 0 : 1; }
    else { p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; p.root.dy = lf % 4 < 2 ? -1 : 0; }
  } else if (beat === 'tickle') {
    // dusting its own tummy... it tickles! giggles, down on its bottom, feet kicking
    b.x = DUST_MID; b.face = 1; st.duster = 'tummy';
    if (lf < 10) { p.armR.rot = 45; st.swish = lf % 4 < 2 ? -1 : 1; p.face.lookY = 1; p.face.mouth = lf < 6 ? 'happy' : 'excited'; }
    else if (lf < 34) { sit(p); p.footL.dy = lf % 4 < 2 ? -2 : 0; p.footR.dy = lf % 4 < 2 ? 0 : -2; p.body.stretch += lf % 2; p.face.eye = 'happy'; p.face.mouth = 'excited'; p.face.blush = true; p.armR.rot = 45; p.armL.rot = lf % 4 < 2 ? 90 : 45; st.swish = lf % 2 ? 1 : -1; p.head.dx = lf % 6 < 3 ? 0 : 1; }
    else { p.face.eye = 'happy'; p.face.mouth = 'happy'; p.armL.rot = 135; st.duster = 'up'; p.armR.rot = 180; }
  } else if (beat === 'spin') {
    // after its own tail with the duster: round and round, dizzy
    b.x = DUST_MID; st.duster = 'up'; p.armR.rot = 180;
    if (lf < 24) { b.face = Math.floor(lf / 3) % 2 ? -1 : 1; p.root.dy = lf % 6 < 3 ? -1 : 0; p.face.lookX = -1; p.face.mouth = 'excited'; p.tail.rot = 30; st.swish = lf % 2 ? 1 : -1; }
    else { b.face = 1; st.dizzy = lf - 24; p.face.eye = lf < 36 ? 'dizzy' : 'happy'; p.root.dx = lf % 8 < 4 ? -1 : 1; p.face.mouth = 'excited'; }
  }
  if (f < 10 && o.phase === 'work') { hop(p, f, 10, 3); p.face.eye = 'happy'; p.face.mouth = 'excited'; }
  return st;
};
function dustQuiet(o, st) {
  const { b } = st; const p = b.pose; const f = o.f; const pt = fr(o.phaseT ?? 1e9);
  b.x = DUST_MID; b.face = 1; st.duster = 'lap';
  alive(p, f, o.seed, { wag: 0.25, tail: 12, still: true });
  if (pt < 14) { p.armL.rot = 135; p.armR.rot = -135; p.body.stretch = 1; p.face.eye = 'closed'; p.face.mouth = 'o'; st.duster = 'up'; return st; }
  // a sit against the shelf, the duster in its lap, humming
  sit(p); p.body.stretch += f % 36 < 18 ? 0 : 0.6; p.face.eye = 'happy'; p.face.mouth = f % 30 < 15 ? 'o' : 'happy'; p.head.dx = f % 48 < 24 ? 0 : 1;
  st.hum = { period: 24, life: 36 };
  return st;
}
function dustFinish(o, st) {
  const { b } = st; const p = b.pose; const f = fr(o.finishT);
  alive(p, f, o.seed, { still: f > 28 });
  if (f < 16) {
    // two big hops, a swish at the top of each: the fuzz, then the web, gone
    const k = f < 8 ? 0 : 1; const lf = f % 8;
    b.x = DUST_MID - 1; b.face = k ? -1 : 1; hop(p, lf, 8, 15); p.armR.rot = 180; st.swish = f % 2 ? 1 : -1; p.face.mouth = 'excited'; p.face.lookY = -1;
    st.dust = f < 4 ? 2 : f < 12 ? 1 : 0; if (lf === 4) st.fx.puff = 0;
  } else { st.dust = 0; b.x = DUST_MID; b.face = 1; tada(p, f - 16, o.seed); st.sparkles = f - 16; st.duster = 'up'; }
  return st;
}
DUST_SCENE.draw = function dustDraw(px, st, look, o) {
  const { b } = st;
  for (let i = 0; i < st.dust; i += 1) {
    const d = DUST[i];
    if (d.k === 'web') for (const [wx, wy] of WEB) px(d.x + d.d * wx, d.y + wy, 'rgba(255,255,255,0.7)');
    else for (let k = 0; k < 6; k += 1) { px(d.x + k, d.y, 'rgba(160,150,162,0.9)'); if (k > 0 && k < 5) px(d.x + k, d.y - 1, 'rgba(205,198,208,0.85)'); if (k === 2) px(d.x + k, d.y - 2, 'rgba(225,220,228,0.7)'); }
  }
  drawBuddy(px, look.rig, b);
  const d = art('duster', ...DUSTER);
  const [rx, ry] = paw(b, 'R');
  if (st.duster === 'up') put(px, d, rx - 2 + (st.swish || 0), ry - 7);
  else if (st.duster === 'tummy') { const [x, y] = at(b, 12, 20, 'root'); put(px, art('dusterflat', ['pPp....', 'pPphhhh', 'pPp....'], DUSTER[1]), b.face > 0 ? x - 4 + (st.swish || 0) : x - 2 - (st.swish || 0), y - 1, b.face < 0); }
  else if (st.duster === 'lap') { const [x, y] = at(b, 12, 20, 'root'); put(px, art('dusterflat', ['pPp....', 'pPphhhh', 'pPp....'], DUSTER[1]), x - 3, y - 1); }
  const [hx, hy] = at(b, 12, headTop(look.rig), 'head');
  if (st.fx.puff != null) put(px, art('gpuff', ['.dd.', 'dDDd'], { d: '#c9c0cc', D: '#ece6ee' }), rx - 2 + (st.swish || 0) + st.fx.puff, ry - 9 - st.fx.puff);
  if (st.cloud) {
    // the dust round its nose (ah... ah...), then blown off in a fan by the sneeze
    const c = st.cloud; const P = art('gpuff', ['.dd.', 'dDDd'], { d: '#c9c0cc', D: '#ece6ee' });
    if (c.blow == null) for (let i = 0; i < 3; i += 1) { const a = i * 2.1 + c.k * 0.35; put(px, P, Math.round(hx - 2 + Math.cos(a) * 7), Math.round(hy + 9 + Math.sin(a) * 2)); }
    else for (let i = 0; i < 4; i += 1) { const d = 7 + c.blow * 3 + (i % 2) * 2; put(px, P, Math.round(hx - 2 + b.face * d), Math.round(hy + 6 + (i - 1.5) * (2.5 + c.blow * 0.8))); }
  }
  if (st.fx.choo != null && st.fx.choo < 4) for (const [dx, dy] of [[8, -3], [9, 0], [8, 3]]) for (let i = 0; i < 2; i += 1) px(hx + b.face * (dx + i + st.fx.choo), hy + 7 + dy, '#fff9db');
  if (st.dizzy != null && st.dizzy < 14) { const a = st.dizzy / 2; for (let i = 0; i < 2; i += 1) sparkle(px, Math.round(hx + Math.cos(a + i * Math.PI) * 7), Math.round(hy - 3 + Math.sin(a + i * Math.PI) * 2), false); }
  if (st.hum) notes(px, b, o.f, st.hum === true ? {} : st.hum);
  if (st.sparkles != null) [[SHELF.x + 6, SHELF.y + 19], [SHELF.x + 22, SHELF.y + 23], [SHELF.x + 9, SHELF.y + 35], [SHELF.x + 27, SHELF.y + 33]].forEach(([x, y], i) => { const a = st.sparkles - i * 4; if (a >= 0) sparkle(px, x, y, Math.floor((a + i * 5) / 9) % 2 === 0); });
};

const SCENES = { bed: BED, teeth: TEETH, dressed: DRESSED, clothes: CLOTHES, floor: FLOOR, books: BOOKS, shower: SHOWER_SCENE, vacuum: VACUUM_SCENE, dust: DUST_SCENE, generic: GENERIC_SCENE };
BED.background = (st) => (st.made ? 'done' : 'work');
TEETH.background = () => 'work';

// ---------- drawing a frame ----------

/**
 * Paints one frame of a chore scene into data (SCENE.w x SCENE.h RGBA bytes; a new array when not
 * given). o: {
 *   kid: the app's kid (its buddy, its furniture via furniture.js homeLayout, its color), or
 *   buddy / layout / color given directly,
 *   role: a house chore role (sceneFor), t: ms since the first tap, part: 0 to 1 (the song so far),
 *   phase: 'work' | 'over' | 'quiet' | 'finish', finishT: ms since the second tap (finish),
 *   phaseT: ms since the phase began (quiet: the buddy settles down first; optional),
 *   seed: which silly beats come in which order (any whole number),
 * }. Returns data, or null for a role with no scene.
 */
export function paintScene(o, data = new Uint8ClampedArray(N * N * 4)) {
  const id = sceneFor(o.role);
  if (!id) return null;
  const scene = SCENES[id];
  const look = lookOf(o);
  const phase = PHASES.includes(o.phase) ? o.phase : 'work';
  const f = fr(phase === 'finish' && o.finishT == null ? 0 : o.t);
  const opts = { ...o, phase, f, part: clamp(Number(o.part) || 0, 0, 1), seed: (o.seed | 0) || 1, variant: o.role === 'pajamas' ? 'pajamas' : '' };
  const st = scene.frame(opts, look);
  data.set(background(scene, look, scene.background(st)));
  const { x0, y0 } = scene.window(look);
  scene.draw(painter(data, x0, y0), st, look, opts);
  return data;
}

/** Draws a frame on a canvas's 2D context at one art pixel per canvas pixel (SCENE.w x SCENE.h). */
export function drawScene(ctx, o) {
  let img = ctx.__kqScene;
  if (!img || img.width !== N) { img = ctx.createImageData(N, N); ctx.__kqScene = img; }
  if (!paintScene(o, img.data)) return false;
  ctx.putImageData(img, 0, 0);
  return true;
}

/** How long one cycle of a scene's work beats is, in frames (12 a second), or 0 for a role with no scene. */
export function sceneCycle(role) {
  const id = sceneFor(role);
  return id ? SCENES[id].plan.flat().reduce((s, [, n]) => s + n, 0) : 0;
}

/** The scene's window on the room (room pixels), for tests and previews. */
export function sceneWindow(o) {
  const id = sceneFor(o.role);
  if (!id) return null;
  const { x0, y0 } = SCENES[id].window(lookOf(o));
  return { x: x0, y: y0, w: N, h: N };
}
