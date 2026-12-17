// Craft rig: a scanned Craft House animal (a look from pagescan.js) as a whole-pixel puppet,
// in the spirit of rig.js. The page template's masks (craftpage.js partMasks) give every
// part's whole shape, also where a part in front hides it, and the picture is cut into those
// parts again; a tail is cut once more into its base and its tip. Where a part shows, its
// colors are the kid's own. Where it is hidden the photo held no color for it, so that is
// painted in from the part's own nearest showing pixels ("under-painting"): when a leg steps
// out from under the body, what comes into view is more of that leg, never a hole and never
// its neighbor's color. Each piece carries its whole outline and the lines and solid shapes
// drawn on it. A frame is drawn back to front, the way the page is printed: each piece's
// colors, then its ink, every piece shifted by whole pixels only, so a piece in front hides
// what it covers and standing still gives back the look itself. Poses: standing, a blink,
// asleep, and the frames of the animal's own way of moving: a walk, a hop (with how high each
// frame is off the ground) or the little stirrings of a bird on its perch; a home stands
// still. Pure functions on typed arrays, no DOM.
import { partMasks, zOrder, INK, SPRITE } from './craftpage.js';

/** Pixels of room round the sprite in a frame, so a shifted piece is never cut off. */
export const PAD = 3;
/** How far a tail's base is painted on under its tip, so the sway opens no gap between the two. */
export const GROW = 3;
/** The under-painting takes the color most used within this many pixels of the nearest showing pixel, */
const NEAR = 6;
/** and counts first only the pixels at least this far inside the part, where a neighbor's color seldom strays. */
const DEEP = 2;

const unhex = (h) => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const DARK = unhex(INK);
const N8 = [-1, 0, 1, 0, 0, -1, 0, 1, -1, -1, 1, -1, -1, 1, 1, 1];

/**
 * A pose says how far, in whole pixels, each piece moves from where the page draws it, facing
 * the way the page draws the animal (the fox faces right):
 *   bob, lean: the body down and forward, and with it everything that rides on it;
 *   head, tip: the head (with its ears) and a tail's tip against the body: down, or [dx, dy];
 *   near, far: the near and the far legs [dx, dy], which stand on their own, not on the body;
 *   back, front: the back and the front legs [dx, dy] instead, for a pose that tells those apart;
 *   parts: { role: [dx, dy] } for every piece of that role: a leg's in place of the above, any
 *     other piece's against the body (a wing, a tail).
 * No piece moves further than PAD either way.
 */
export const WALK = [
  { near: [2, 0], far: [-2, 0], bob: 0, head: 0, tip: 0 },
  { near: [0, 0], far: [0, -1], bob: -1, head: 1, tip: 1 },
  { near: [-2, 0], far: [2, 0], bob: 0, head: 0, tip: 0 },
  { near: [0, -1], far: [0, 0], bob: -1, head: 1, tip: 1 },
];
export const STAND = { near: [0, 0], far: [0, 0], bob: 0, head: 0, tip: 0 };
/** How far the animal moves forward in one walk frame, in sprite pixels. */
export const STRIDE = 2;

/**
 * A hop, six frames, each drawn with the whole animal HOP.lift off the ground: it ducks, pushes
 * off (the back feet still reach for the ground while the body is up and forward), rises and
 * flies with its back legs trailing and its front legs reaching, comes down, and lands on its
 * front feet. Then it sits a moment.
 */
export const HOP = {
  poses: [
    { head: [0, 2], back: [1, 0] },
    { head: [1, -1], front: [1, -1], back: [-1, 3] },
    { head: [1, -1], front: [2, -1], back: [-3, 2] },
    { head: [1, 0], front: [3, 0], back: [-3, 1] },
    { head: [0, 0], front: [2, 2], back: [-2, 0] },
    { head: [0, 1], front: [1, 3], back: [-1, 0] },
  ],
  lift: [0, 6, 14, 19, 13, 4], step: [0, 3, 5, 5, 5, 3], hold: [2, 1, 1, 1, 1, 1], rest: 10,
};
/**
 * A bird on its perch, feet planted: it bobs its head to one side and to the other, as an owl
 * does to see how far away a thing is, then lifts a wing and puffs itself up for a moment, its
 * tail tipped. Then it stands still for a few seconds.
 */
export const PERCH = {
  poses: [
    { head: [-3, 0] },
    { head: [3, 0] },
    { head: [0, 0], parts: { wing: [0, -1] } },
    { bob: -1, head: [0, -1], tip: 1, parts: { wing: [0, -2] } },
  ],
  lift: [0, 0, 0, 0], step: [0, 0, 0, 0], hold: [4, 4, 2, 3], rest: 22,
};
const STROLL = { poses: WALK, lift: [0, 0, 0, 0], step: [STRIDE, STRIDE, STRIDE, STRIDE], hold: [1, 1, 1, 1], rest: 0 };
const STILL = { poses: [STAND, STAND, STAND, STAND], lift: [0, 0, 0, 0], step: [0, 0, 0, 0], hold: [1, 1, 1, 1], rest: 0 };

/** Does this page's animal walk? (One that hops or perches moves in its own way; a home stands.) */
export const walks = (t) => t.kind !== 'home' && (t.moves === undefined || t.moves === 'walk');
/**
 * A page's own way of moving: { poses, lift, step, hold (a whole number for each pose), rest }.
 * lift: how many pixels the whole animal is off the ground in each frame; step: how far it
 * travels forward on each beat a frame shows; hold: how many beats each frame shows; rest: how
 * many beats it stands after a round of them. A home stands still.
 */
export const movesOf = (t) => (t.kind === 'home' ? STILL : t.moves === 'hop' ? HOP : t.moves === 'perch' ? PERCH : STROLL);
/** The poses a page's puppet cycles through as it moves. */
export const posesFor = (t) => movesOf(t).poses;

// Which group a piece moves with: legs by the last letter of their role (n near, f far).
function groupOf(role) {
  if (role === 'head' || role === 'ear') return 'head';   // ears ride on the head
  if (/^leg-.n$/.test(role) || role === 'leg-n') return 'near';
  if (/^leg-.f$/.test(role) || role === 'leg-f') return 'far';
  return 'body';
}
const pair = (v) => (Array.isArray(v) ? v : [0, v || 0]);
const held = (v) => Math.max(-PAD, Math.min(PAD, Math.round(v) || 0));
/** How far a piece ({ role, group }) moves in a pose: [dx, dy]. */
function shiftOf(pose, piece) {
  const own = pose.parts?.[piece.role]; let s;
  if (piece.group === 'near' || piece.group === 'far') {
    s = own || (/^leg-b/.test(piece.role) ? pose.back : /^leg-f.$/.test(piece.role) ? pose.front : null) || pose[piece.group] || [0, 0];
  } else {
    const on = own || (piece.group === 'head' ? pair(pose.head) : piece.group === 'tip' ? pair(pose.tip) : [0, 0]);
    s = [(pose.lean || 0) + on[0], (pose.bob || 0) + on[1]];
  }
  return [held(s[0]), held(s[1])];
}

// A part's colors over its whole shape, as palette indexes (-1 outside it): the look's own
// where the part shows. Where a part in front hides it, each pixel finds the nearest showing
// pixel of its own part (a ring at a time through the hidden rest of the shape) and takes the
// color most used among the part's showing pixels within NEAR of that one. The pixels right
// at the edge are the likeliest to hold a neighbor's color that strayed over the line, and
// they are the nearest ones, so the count is first taken DEEP inside the part and only falls
// back on every showing pixel when none is that deep.
function underPaint(look, P, w, h) {
  const n = w * h; const col = new Int16Array(n).fill(-1); const src = new Int32Array(n).fill(-1); let ring = [];
  for (let k = 0; k < n; k += 1) if (P.show[k] && look.px[k]) { col[k] = look.px[k] - 1; src[k] = k; ring.push(k); }
  if (!ring.length) return col;
  const votes = new Uint16Array(look.pal.length); const all = new Uint32Array(look.pal.length); const deep = new Uint8Array(n);
  for (const k of ring) {
    all[col[k]] += 1;
    const x = k % w; const y = (k - x) / w; let inside = x >= DEEP && y >= DEEP && x < w - DEEP && y < h - DEEP;
    for (let v = y - DEEP; inside && v <= y + DEEP; v += 1) for (let u = x - DEEP; u <= x + DEEP; u += 1) if (!P.show[v * w + u]) { inside = false; break; }
    if (inside) deep[k] = 1;
  }
  let main = 0; for (let c = 1; c < all.length; c += 1) if (all[c] > all[main]) main = c;
  while (ring.length) {
    const next = [];
    for (const k of ring) {
      const x = k % w; const y = (k - x) / w;
      for (let d = 0; d < 16; d += 2) {
        const u = x + N8[d]; const v = y + N8[d + 1]; if (u < 0 || v < 0 || u >= w || v >= h) continue;
        const j = v * w + u; if (!P.fill[j] || src[j] >= 0) continue;
        src[j] = src[k]; next.push(j);
      }
    }
    ring = next;
  }
  const known = new Map();
  const round = (q) => {   // the color most used round showing pixel q
    if (known.has(q)) return known.get(q);
    const x = q % w; const y = (q - x) / w; let best = -1;
    for (const core of [1, 0]) {
      votes.fill(0); let any = false;
      for (let v = Math.max(0, y - NEAR); v <= Math.min(h - 1, y + NEAR); v += 1) for (let u = Math.max(0, x - NEAR); u <= Math.min(w - 1, x + NEAR); u += 1) { const j = v * w + u; if (col[j] >= 0 && P.show[j] && (!core || deep[j])) { votes[col[j]] += 1; any = true; } }
      if (!any) continue;
      best = core ? 0 : col[q]; for (let c = 0; c < votes.length; c += 1) if (votes[c] > votes[best]) best = c;   // with no deep pixel near, q's own color wins a tie
      break;
    }
    known.set(q, best);
    return best;
  };
  for (let k = 0; k < n; k += 1) if (P.fill[k] && col[k] < 0) col[k] = src[k] >= 0 ? round(src[k]) : main;
  return col;
}

/**
 * Cuts a look (pagescan.js lookA or lookB: { w, h, pal, px }) of a template into a puppet:
 * { w, h, sw, sh, pal, pieces, eyes, rest }. w and h are a frame's size (the sprite, sw x sh,
 * and PAD all round). pieces come back to front; each is { id, role, part, group, idx, col,
 * ink }: idx the frame pixels of its whole shape with col their palette indexes (the look's
 * where the part shows, under-painting where it is hidden), ink the frame pixels of its
 * outline and of the lines and solid shapes on it. A page of any kind and any way of moving
 * makes a puppet. long: the sprite's long side, for a look cut smaller (shrinkLook).
 */
export function makePuppet(look, t, long = SPRITE) {
  const m = partMasks(t, long); const { w, h, owner } = m; const n = w * h; const W = w + 2 * PAD;
  if (look.w !== w || look.h !== h) throw new Error(`the look is ${look.w} x ${look.h}, the page's sprite ${w} x ${h}`);
  const pal = look.pal.map(unhex);
  const at = (k) => (Math.floor(k / w) + PAD) * W + (k % w) + PAD;   // a sprite pixel's place in a frame
  const pieces = [];
  for (const i of zOrder(t)) {
    const P = m.parts[i]; const col = underPaint(look, P, w, h);
    const reach = (k) => Math.hypot((k % w) + 0.5 - P.pivot[0], Math.floor(k / w) + 0.5 - P.pivot[1]);
    // the pixels further than `from` and no further than `to` from the pivot (all of them when the part is not cut)
    const piece = (id, role, group, from, to) => {
      const idx = []; const c = []; const ink = [];
      for (let k = 0; k < n; k += 1) {
        if (col[k] < 0 && !P.ink[k]) continue;
        if (to !== undefined) { const d = reach(k); if (d <= from || d > to) continue; }
        if (col[k] >= 0) { idx.push(at(k)); c.push(col[k]); }
        if (P.ink[k]) ink.push(at(k));
      }
      pieces.push({ id, role, part: i, group, idx: Int32Array.from(idx), col: Uint8Array.from(c), ink: Int32Array.from(ink) });
    };
    if (P.role !== 'tail' || !P.pivot) { piece(P.id, P.role, groupOf(P.role)); continue; }
    // a tail: its far end is a piece of its own just in front, and the base runs on a little under it
    let far = 0; for (let k = 0; k < n; k += 1) if (P.fill[k]) far = Math.max(far, reach(k));
    piece(P.id, P.role, 'body', -1, 0.6 * far + GROW);
    piece(`${P.id}-tip`, 'tail-tip', 'tip', 0.6 * far, Infinity);
  }

  // the eyes, for blinking: for each, the pixels it is drawn with, the head's most-used color
  // round them to close it with, and a line across its middle
  const eyes = [];
  m.eyes.forEach((e, a) => {
    const lidPx = m.lids[a]; if (!lidPx.length) return;
    const inLid = new Uint8Array(n); for (const k of lidPx) inLid[k] = 1;
    const mid = lidPx[lidPx.length >> 1];
    let head = pieces.findIndex((p) => p.group === 'head' && p.part === owner[mid] - 1);
    if (head < 0) head = pieces.findIndex((p) => p.group === 'head' && m.parts[p.part].fill[mid]);
    const tally = new Map(); let x0 = w; let x1 = -1; const row = Math.floor(e[1]);
    for (const k of lidPx) {
      const x = k % w; const y = (k - x) / w;
      if (y === row) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      for (let v = y - 2; v <= y + 2; v += 1) {
        for (let u = x - 2; u <= x + 2; u += 1) {
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const q = v * w + u;
          if (head >= 0 && !inLid[q] && !m.ink[q] && look.px[q] && owner[q] === pieces[head].part + 1) tally.set(q, look.px[q] - 1);
        }
      }
    }
    const votes = new Map(); for (const c of tally.values()) votes.set(c, (votes.get(c) || 0) + 1);
    let lid = null; for (const [c, v] of votes) if (lid === null || v > votes.get(lid)) lid = c;
    if (head >= 0 && lid !== null && x1 >= x0) eyes.push({ piece: head, lid, idx: Int32Array.from(lidPx, at), row: (row + PAD) * W + PAD, x0, x1 });
  });
  const pup = { w: W, h: h + 2 * PAD, sw: w, sh: h, pal, pieces, eyes, rest: null };
  const still = drawFrame(pup, STAND);
  pup.rest = new Uint8Array(pup.w * pup.h); for (let j = 0; j < pup.rest.length; j += 1) pup.rest[j] = still.data[4 * j + 3] ? 1 : 0;
  return pup;
}

/**
 * One frame of the puppet in a pose (STAND, one of WALK, of HOP.poses or of PERCH.poses, or any
 * pose as described at WALK), with blink: true to shut its eyes. Returns { w, h, data } with data RGBA bytes, clear
 * outside the animal. The same puppet and pose always give the same bytes.
 */
export function drawFrame(pup, pose = STAND, blink = false) {
  const { w, h, pieces, pal } = pup; const n = w * h;
  const color = new Int16Array(n).fill(-1);   // palette index, -1 clear
  const ink = new Uint8Array(n);
  const who = new Int8Array(n).fill(-1);   // the piece on top
  const off = pieces.map((p) => { const [dx, dy] = shiftOf(pose, p); return dy * w + dx; });
  pieces.forEach((p, r) => {   // back to front: a piece's colors hide what is behind it, its ink goes on top
    const o = off[r];
    for (let i = 0; i < p.idx.length; i += 1) { const j = p.idx[i] + o; color[j] = p.col[i]; ink[j] = 0; who[j] = r; }
    for (let i = 0; i < p.ink.length; i += 1) { const j = p.ink[i] + o; ink[j] = 1; who[j] = r; }
  });
  const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (color[y * w + x] >= 0 || ink[y * w + x] > 0);
  if (pup.rest) {
    // a clear spot shut in by the animal, where it was whole standing still (two pieces pulled
    // further apart than they overlap), is filled with the color of the piece furthest back beside it
    const behind = (x, y) => {
      let best = -1; let c = -1;
      for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v += 1) {
        for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u += 1) { const j = v * w + u; if (color[j] >= 0 && !ink[j] && (best < 0 || who[j] < best)) { best = who[j]; c = color[j]; } }
      }
      return c;
    };
    const out = new Uint8Array(n); const stack = [];
    for (let x = 0; x < w; x += 1) stack.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y += 1) stack.push(y * w, y * w + w - 1);
    while (stack.length) {
      const j = stack.pop(); if (out[j] || color[j] >= 0 || ink[j]) continue;
      out[j] = 1; const x = j % w;
      if (x > 0) stack.push(j - 1); if (x < w - 1) stack.push(j + 1); if (j >= w) stack.push(j - w); if (j < n - w) stack.push(j + w);
    }
    const holes = [];
    for (let j = 0; j < n; j += 1) if (pup.rest[j] && !out[j] && color[j] < 0 && !ink[j]) holes.push([j, behind(j % w, Math.floor(j / w))]);
    for (const [j, c] of holes) { if (c >= 0) { color[j] = c; who[j] = 0; } else ink[j] = 1; }
  }
  // any edge of the animal left with no outline gets one (where a tail's tip has swayed off its base)
  const edge = [];
  for (let y = 0, j = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, j += 1) {
      if (color[j] < 0 || ink[j]) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || (color[j - 1] < 0 && !ink[j - 1]) || (color[j + 1] < 0 && !ink[j + 1]) || (color[j - w] < 0 && !ink[j - w]) || (color[j + w] < 0 && !ink[j + w])) edge.push(j);
    }
  }
  for (const j of edge) ink[j] = 1;
  // and a one-pixel slit left between two pieces, where the animal was whole standing still, is shut
  // with ink; then any that shutting those has made of a wider gap's corner, until none is left
  for (let round = 0; pup.rest && round < 4; round += 1) {
    const slit = [];
    for (let y = 0, j = 0; y < h; y += 1) for (let x = 0; x < w; x += 1, j += 1) if (pup.rest[j] && !op(x, y) && ((op(x - 1, y) && op(x + 1, y)) || (op(x, y - 1) && op(x, y + 1)))) slit.push(j);
    if (!slit.length) break;
    for (const j of slit) ink[j] = 1;
  }
  // each eye shut: the head's color over it, and a line across its middle
  for (const { piece, lid, idx, row, x0, x1 } of blink ? pup.eyes : []) {
    const o = off[piece];
    for (const k of idx) { const j = k + o; if (color[j] >= 0 || ink[j]) { color[j] = lid; ink[j] = 0; } }
    for (let u = x0; u <= x1; u += 1) ink[row + u + o] = 1;
  }
  const data = new Uint8ClampedArray(n * 4);
  for (let j = 0; j < n; j += 1) {
    const c = ink[j] ? DARK : color[j] >= 0 ? pal[color[j]] : null; if (!c) continue;
    data[4 * j] = c[0]; data[4 * j + 1] = c[1]; data[4 * j + 2] = c[2]; data[4 * j + 3] = 255;
  }
  return { w, h, data };
}

/** A frame turned to face the other way. */
export function mirror(f) {
  const data = new Uint8ClampedArray(f.data.length);
  for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) { const a = 4 * (y * f.w + x); const b = 4 * (y * f.w + f.w - 1 - x); for (let c = 0; c < 4; c += 1) data[b + c] = f.data[a + c]; }
  return { w: f.w, h: f.h, data };
}

/**
 * Asleep: the head sunk two pixels into the body, a tail's tip drooping, and the body itself a
 * pixel lower where there is room under it (a frog's belly is on the ground already). The feet
 * stay where they stand. Drawn with every eye shut.
 */
export function sleepPose(pup) {
  let body = -1; let all = -1;
  for (const p of pup.pieces) {
    let low = -1; for (const j of p.idx) low = Math.max(low, Math.floor(j / pup.w)); for (const j of p.ink) low = Math.max(low, Math.floor(j / pup.w));
    all = Math.max(all, low); if (p.group !== 'near' && p.group !== 'far') body = Math.max(body, low);
  }
  return { bob: Math.min(1, Math.max(0, all - body)), head: [0, 2], tip: 1 };
}

/**
 * A look (pagescan.js lookA or lookB, at SPRITE size) cut smaller, for a puppet with its long
 * side at `long` pixels: { w, h, pal, px, ink } with the same colors. The page itself is cut
 * at that size (partMasks), so every outline is drawn fresh, one pixel wide, and each pixel
 * takes the color most used among the look's pixels it covers: those of its own part first
 * (and of them the ones the outline does not cover), so a part never takes its neighbor's
 * color across the line between them.
 */
export function shrinkLook(look, t, long) {
  const big = partMasks(t); const m = partMasks(t, long);
  if (look.w !== big.w || look.h !== big.h) throw new Error(`the look is ${look.w} x ${look.h}, the page's sprite ${big.w} x ${big.h}`);
  if (m.w === big.w && m.h === big.h) return look;
  const r = big.s / m.s; const px = new Uint8Array(m.w * m.h); const votes = new Uint16Array(3 * (look.pal.length + 1)); const colors = look.pal.length + 1;
  for (let y = 0, k = 0; y < m.h; y += 1) {
    const v0 = Math.floor(y * r); const v1 = Math.min(big.h, Math.max(v0 + 1, Math.ceil((y + 1) * r)));
    for (let x = 0; x < m.w; x += 1, k += 1) {
      const own = m.owner[k]; if (!own) continue;
      const u0 = Math.floor(x * r); const u1 = Math.min(big.w, Math.max(u0 + 1, Math.ceil((x + 1) * r)));
      votes.fill(0);
      for (let v = v0; v < v1; v += 1) {
        for (let u = u0; u < u1; u += 1) {
          const j = v * big.w + u; const c = look.px[j]; if (!c) continue;
          votes[2 * colors + c] += 1;
          if (big.owner[j] === own) { votes[colors + c] += 1; if (!big.ink[j]) votes[c] += 1; }
        }
      }
      for (let tier = 0; tier < 3 && !px[k]; tier += 1) {
        let best = 0; for (let c = 1; c < colors; c += 1) if (votes[tier * colors + c] > votes[tier * colors + best]) best = c;
        if (votes[tier * colors + best]) px[k] = best;
      }
    }
  }
  return { w: m.w, h: m.h, pal: look.pal, px, ink: m.ink };
}

// A shift for a puppet f times the size: as far in proportion, and never lost (one pixel at least).
const eased = (v, f) => (v ? Math.sign(v) * Math.max(1, Math.round(Math.abs(v) * f)) : 0);
const easedPair = (v, f) => (Array.isArray(v) ? [eased(v[0], f), eased(v[1], f)] : eased(v || 0, f));
/** A pose for a puppet f times the size of the one it was written for. */
export function scalePose(pose, f) {
  const out = {};
  for (const [key, v] of Object.entries(pose)) out[key] = key === 'parts' ? Object.fromEntries(Object.entries(v).map(([role, s]) => [role, easedPair(s, f)])) : easedPair(v, f);
  return out;
}

/**
 * Every frame a look needs: { stand, blink, sleep, walk: [frames], lift, step, hold, rest, long }.
 * walk is a round of the animal's own way of moving (the walk's four frames, the hop's six,
 * the stirring on a perch; a home's stand), all frames the same size; lift, step, hold and
 * rest are how it is played (movesOf). sleep is one frame: a home's is its stand.
 * o.long: the puppet's long side in pixels (SPRITE when it is not given). A smaller puppet is
 * cut from the same look (shrinkLook) and moves as far in proportion to its size.
 */
export function puppetFrames(look, t, o = {}) {
  const long = o.long || SPRITE; const f = long / SPRITE; const small = f !== 1;
  const pup = makePuppet(small ? shrinkLook(look, t, long) : look, t, long); const m = movesOf(t); const home = t.kind === 'home';
  const pose = (p) => (small ? scalePose(p, f) : p); const far = (list) => (small ? list.map((v) => eased(v, f)) : [...list]);
  return {
    walk: m.poses.map((p) => drawFrame(pup, pose(p))), stand: drawFrame(pup, STAND), blink: drawFrame(pup, STAND, true),
    sleep: home ? drawFrame(pup, STAND) : drawFrame(pup, pose(sleepPose(pup)), true),
    lift: far(m.lift), step: far(m.step), hold: [...m.hold], rest: m.rest, long, pup,
  };
}

/**
 * A home's picture in two layers, for an animal to stand between: { w, h, back, front, door, perch }.
 * back holds the parts with role 'back' (and any other), front those with role 'front' (null
 * when the page has none); each is a frame { w, h, data } the size of the home's stand, and
 * front drawn over back gives the stand itself. door: [x, y, width] in frame pixels, the
 * middle of the doorway's floor and how wide the doorway is (null on a page with no door): an
 * animal with its feet there, drawn after back and before front, is at home.
 */
export function homeFrames(look, t, long = SPRITE) {
  const pup = makePuppet(long === SPRITE ? look : shrinkLook(look, t, long), t, long); const m = partMasks(t, long);
  const layer = (keep) => { const pieces = pup.pieces.filter(keep); return pieces.length ? drawFrame({ ...pup, pieces, eyes: [], rest: null }, STAND) : null; };
  const isFront = (p) => p.role === 'front';
  return { w: pup.w, h: pup.h, back: layer((p) => !isFront(p)), front: layer(isFront), door: m.door ? [m.door[0] + PAD, m.door[1] + PAD, m.door[2]] : null, perch: m.perch ? [m.perch[0] + PAD, m.perch[1] + PAD] : null };
}
