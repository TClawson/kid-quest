// Craft rig: a scanned Craft House animal (a look from pagescan.js) as a whole-pixel puppet,
// in the spirit of rig.js. The picture is cut into its parts again with the page template's
// masks (craftpage.js partMasks), and the tail into its base and its tip. Each piece's edge
// colors are grown three pixels under the pieces in front of it ("under-painting"), so when a
// leg steps or the body bobs, what shows in the gap is the color that would be there, never a
// hole. A frame is drawn back to front: each piece's colors, then its ink, every piece shifted
// by whole pixels only. Ink along a cut where a piece in front meets it is only drawn while
// that front piece has not moved, so a moved leg never leaves a second line behind, and any
// edge of the animal left without its outline gets one. Poses: a four-frame walk, standing,
// and a blink. Pure functions on typed arrays, no DOM.
import { partMasks, INK } from './craftpage.js';

/** Pixels of room round the sprite in a frame, so a shifted piece is never cut off. */
export const PAD = 3;
/** How far each piece's colors are grown under the pieces in front of it. */
export const GROW = 3;

const unhex = (h) => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const DARK = unhex(INK);

/**
 * The four walk frames and the stand, facing the way the page draws the animal (the fox
 * faces right). Each says how far, in whole pixels, a group of pieces moves: near and far
 * leg pairs [dx, dy], the body's bob, the head against the body, the tail tip's sway.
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

// Which group a piece moves with: legs by the last letter of their role (n near, f far).
function groupOf(role, tip) {
  if (tip) return 'tip';
  if (role === 'head' || role === 'ear') return 'head';   // ears ride on the head
  if (/^leg-.n$/.test(role) || role === 'leg-n') return 'near';
  if (/^leg-.f$/.test(role) || role === 'leg-f') return 'far';
  return 'body';
}
/** A pose's shift for each group: [dx, dy]. */
function shifts(pose) {
  const b = pose.bob || 0;
  return { body: [0, b], head: [0, b + (pose.head || 0)], tip: [0, b + (pose.tip || 0)], near: pose.near || [0, 0], far: pose.far || [0, 0] };
}

/**
 * Cuts a look (pagescan.js lookA or lookB: { w, h, pal, px }) of a template into a puppet:
 * { w, h, pieces, eye, lid }. w and h are a frame's size (the sprite and PAD all round).
 */
export function makePuppet(look, t) {
  const m = partMasks(t); const { w, h, owner } = m; const n = w * h;
  if (look.w !== w || look.h !== h) throw new Error(`the look is ${look.w} x ${look.h}, the page's sprite ${w} x ${h}`);
  const pal = look.pal.map(unhex);
  // the pieces, back to front: each part, and a tail's far half as a piece of its own just in front of it
  const order = t.parts.map((p, i) => i).sort((a, b) => t.parts[a].z - t.parts[b].z || a - b);
  const pieces = []; const pieceAt = new Int8Array(n).fill(-1);
  for (const i of order) {
    const P = m.parts[i]; const base = { id: P.id, role: P.role, part: i, group: groupOf(P.role, false) };
    pieces.push(base);
    if (P.role !== 'tail' || !P.pivot) continue;
    let far = 0;
    for (let k = 0; k < n; k += 1) if (owner[k] === i + 1) far = Math.max(far, Math.hypot((k % w) + 0.5 - P.pivot[0], Math.floor(k / w) + 0.5 - P.pivot[1]));
    pieces.push({ id: `${P.id}-tip`, role: 'tail-tip', part: i, group: 'tip', cut: 0.6 * far, pivot: P.pivot });
  }
  const tipOf = (k, p) => p.cut !== undefined && Math.hypot((k % w) + 0.5 - p.pivot[0], Math.floor(k / w) + 0.5 - p.pivot[1]) > p.cut;
  const which = (k, part) => {   // the piece of a part that pixel k is in
    let best = -1;
    pieces.forEach((p, r) => { if (p.part === part && (p.cut === undefined || tipOf(k, p))) best = r; });
    return best;
  };
  for (let k = 0; k < n; k += 1) if (owner[k]) pieceAt[k] = which(k, owner[k] - 1);

  const N8 = [-1, 0, 1, 0, 0, -1, 0, 1, -1, -1, 1, -1, -1, 1, 1, 1];
  pieces.forEach((p, r) => {
    // its own colors, then grown outward a ring at a time, only under pieces in front of it
    const col = new Int16Array(n).fill(-1); let ring = [];
    for (let k = 0; k < n; k += 1) if (pieceAt[k] === r && look.px[k]) { col[k] = look.px[k] - 1; ring.push(k); }
    const idx = [...ring]; const ownCount = ring.length;
    for (let step = 0; step < GROW; step += 1) {
      const next = [];
      for (const k of ring) {
        const x = k % w; const y = (k - x) / w;
        for (let d = 0; d < 16; d += 2) {
          const u = x + N8[d]; const v = y + N8[d + 1]; if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const j = v * w + u;
          if (col[j] >= 0 || pieceAt[j] <= r) continue;
          col[j] = col[k]; next.push(j);
        }
      }
      idx.push(...next); ring = next;
    }
    p.own = ownCount;
    p.idx = Int32Array.from(idx); p.col = Uint8Array.from(idx, (k) => col[k]);
    // its ink: none where a piece in front covers it; where it touches one, only while that piece keeps still
    const ink = []; const cond = [];
    const mine = m.parts[p.part].ink;
    for (let k = 0; k < n; k += 1) {
      if (!mine[k]) continue;
      const at = pieceAt[k];
      if (at > r) continue;
      if (p.cut !== undefined ? !tipOf(k, p) : pieces[r + 1]?.part === p.part && tipOf(k, pieces[r + 1])) continue;   // the other half of the tail
      const x = k % w; const y = (k - x) / w; let near = 0;
      for (let d = 0; d < 8; d += 2) {
        const u = x + N8[d]; const v = y + N8[d + 1]; if (u < 0 || v < 0 || u >= w || v >= h) continue;
        const q = pieceAt[v * w + u]; if (q > r) near |= 1 << q;
      }
      ink.push(k); cond.push(near);
    }
    p.ink = Int32Array.from(ink); p.cond = Uint32Array.from(cond);
  });
  // the outline of the whole animal that no part claims (a line drawn off every part) stays with the body
  const claimed = new Uint8Array(n); for (const P of m.parts) for (let k = 0; k < n; k += 1) if (P.ink[k]) claimed[k] = 1;
  const loose = []; for (let k = 0; k < n; k += 1) if (m.ink[k] && !claimed[k]) loose.push(k);
  const body = pieces.find((p) => p.group === 'body');
  if (loose.length && body) { body.ink = Int32Array.from([...body.ink, ...loose]); body.cond = Uint32Array.from([...body.cond, ...loose.map(() => 0)]); }

  // the eye, for blinking: the pixels it is drawn with, the head's most-used color round them to
  // close it with, and a line across its middle
  let eye = null;
  if (m.eyes.length && m.lids[0].length) {
    const lidPx = m.lids[0]; const inLid = new Uint8Array(n); for (const k of lidPx) inLid[k] = 1;
    const head = pieces.findIndex((p) => m.parts[p.part].fill[lidPx[lidPx.length >> 1]] && p.group === 'head');
    const tally = new Map(); let x0 = w; let x1 = -1; const row = Math.floor(m.eyes[0][1]);
    for (const k of lidPx) {
      const x = k % w; const y = (k - x) / w;
      if (y === row) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      for (let v = y - 2; v <= y + 2; v += 1) {
        for (let u = x - 2; u <= x + 2; u += 1) {
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const q = v * w + u;
          if (!inLid[q] && !m.ink[q] && look.px[q] && pieceAt[q] === head) tally.set(q, look.px[q] - 1);
        }
      }
    }
    const votes = new Map(); for (const c of tally.values()) votes.set(c, (votes.get(c) || 0) + 1);
    let lid = null; for (const [c, v] of votes) if (lid === null || v > votes.get(lid)) lid = c;
    if (head >= 0 && lid !== null && x1 >= x0) eye = { piece: head, lid, idx: lidPx, row, x0, x1 };
  }
  const pup = { w: w + 2 * PAD, h: h + 2 * PAD, sw: w, sh: h, pal, pieces, eye, rest: null };
  const still = drawFrame(pup, STAND);
  pup.rest = new Uint8Array(pup.w * pup.h); for (let j = 0; j < pup.rest.length; j += 1) pup.rest[j] = still.data[4 * j + 3] ? 1 : 0;
  return pup;
}

/**
 * One frame of the puppet in a pose (WALK[i], STAND, or any { near, far, bob, head, tip }),
 * with blink: true to shut the eye. Returns { w, h, data } with data RGBA bytes, clear
 * outside the animal. The same puppet and pose always give the same bytes.
 */
export function drawFrame(pup, pose = STAND, blink = false) {
  const { w, h, sw, pieces, pal } = pup; const n = w * h;
  const color = new Int16Array(n).fill(-1);   // palette index, -1 clear
  const ink = new Uint8Array(n);
  const who = new Int8Array(n).fill(-1);   // the piece on top
  const grown = new Uint8Array(n);          // 1 where what shows is a piece's under-painting
  const sh = shifts(pose);
  const off = pieces.map((p) => sh[p.group]);
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  pieces.forEach((p, r) => {
    const [dx, dy] = off[r];
    for (let i = 0; i < p.idx.length; i += 1) {
      const k = p.idx[i]; const x = (k % sw) + dx + PAD; const y = Math.floor(k / sw) + dy + PAD;
      const j = y * w + x; color[j] = p.col[i]; ink[j] = 0; who[j] = r; grown[j] = i >= p.own ? 1 : 0;
    }
    for (let i = 0; i < p.ink.length; i += 1) {
      let c = p.cond[i]; let still = true;
      for (let q = 0; c; q += 1, c >>= 1) if (c & 1 && !same(off[q], off[r])) { still = false; break; }
      if (!still) continue;
      const k = p.ink[i]; const j = (Math.floor(k / sw) + dy + PAD) * w + (k % sw) + dx + PAD; ink[j] = 1; who[j] = r; grown[j] = 0;
    }
  });
  // under-painting is there to fill gaps inside the animal: where a step leaves it sticking out at an edge, trim it
  for (let pass = 0; pass < GROW; pass += 1) {
    const trim = [];
    for (let y = 0, j = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1, j += 1) {
        if (!grown[j] || ink[j]) continue;
        const clear = (u, v) => u < 0 || v < 0 || u >= w || v >= h || (color[v * w + u] < 0 && !ink[v * w + u]);
        if (clear(x - 1, y) || clear(x + 1, y) || clear(x, y - 1) || clear(x, y + 1)) trim.push(j);
      }
    }
    if (!trim.length) break;
    for (const j of trim) { color[j] = -1; grown[j] = 0; who[j] = -1; }
  }
  const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && (color[y * w + x] >= 0 || ink[y * w + x] > 0);
  // the color of the piece furthest back beside a clear pixel, to fill it with (-1 for none)
  const behind = (x, y) => {
    let best = -1; let c = -1;
    for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v += 1) {
      for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u += 1) { const j = v * w + u; if (color[j] >= 0 && !ink[j] && (best < 0 || who[j] < best)) { best = who[j]; c = color[j]; } }
    }
    return c;
  };
  const shut = (list) => { for (const [j, c] of list) { if (c >= 0) { color[j] = c; who[j] = 0; } else ink[j] = 1; } };
  // a slit a pixel or two wide, where the animal was whole standing still and two pieces now
  // pull apart, is a crack at a cut: close it
  if (pup.rest) {
    const side = (x, y, ux, uy) => { for (let s = 1; s <= 2; s += 1) if (op(x + s * ux, y + s * uy)) return who[(y + s * uy) * w + x + s * ux]; return null; };
    const crack = (x, y, ux, uy) => { const a = side(x, y, -ux, -uy); const b = side(x, y, ux, uy); return a !== null && b !== null && a !== b; };
    for (let pass = 0; pass < 3; pass += 1) {
      const list = [];
      for (let y = 0, j = 0; y < h; y += 1) for (let x = 0; x < w; x += 1, j += 1) if (pup.rest[j] && !op(x, y) && (crack(x, y, 1, 0) || crack(x, y, 0, 1))) list.push([j, behind(x, y)]);
      if (!list.length) break;
      shut(list);
    }
  }
  // a clear spot shut in by the animal (two legs that cross can close one) is filled from behind
  const out = new Uint8Array(n); const stack = [];
  for (let x = 0; x < w; x += 1) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const j = stack.pop(); if (out[j] || color[j] >= 0 || ink[j]) continue;
    out[j] = 1; const x = j % w;
    if (x > 0) stack.push(j - 1); if (x < w - 1) stack.push(j + 1); if (j >= w) stack.push(j - w); if (j < n - w) stack.push(j + w);
  }
  const holes = [];
  for (let j = 0; j < n; j += 1) if (!out[j] && color[j] < 0 && !ink[j]) holes.push([j, behind(j % w, Math.floor(j / w))]);
  shut(holes);
  // any edge of the animal left with no outline gets one
  const edge = [];
  for (let y = 0, j = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, j += 1) {
      if (color[j] < 0 || ink[j]) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || (color[j - 1] < 0 && !ink[j - 1]) || (color[j + 1] < 0 && !ink[j + 1]) || (color[j - w] < 0 && !ink[j - w]) || (color[j + w] < 0 && !ink[j + w])) edge.push(j);
    }
  }
  for (const j of edge) ink[j] = 1;
  // and a last one-pixel slit left beside a new outline is shut with ink
  if (pup.rest) {
    const slit = [];
    for (let y = 0, j = 0; y < h; y += 1) for (let x = 0; x < w; x += 1, j += 1) if (pup.rest[j] && !op(x, y) && ((op(x - 1, y) && op(x + 1, y)) || (op(x, y - 1) && op(x, y + 1)))) slit.push(j);
    for (const j of slit) ink[j] = 1;
  }
  if (blink && pup.eye) {   // the eye shut: the head's color over it, and a line across its middle
    const { piece, lid, idx, row, x0, x1 } = pup.eye; const [dx, dy] = off[piece];
    for (const k of idx) { const j = (Math.floor(k / sw) + dy + PAD) * w + (k % sw) + dx + PAD; if (color[j] >= 0 || ink[j]) { color[j] = lid; ink[j] = 0; } }
    for (let u = x0; u <= x1; u += 1) ink[(row + dy + PAD) * w + u + dx + PAD] = 1;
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

/** Every frame a look needs: { walk: [four frames], stand, blink }. */
export function puppetFrames(look, t) {
  const pup = makePuppet(look, t);
  return { walk: WALK.map((p) => drawFrame(pup, p)), stand: drawFrame(pup, STAND), blink: drawFrame(pup, STAND, true), pup };
}
