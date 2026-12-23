// Craft live: a scanned Craft House animal that moves like the buddies (rig.js, live.js). The
// puppet craftrig.js cuts from a look (its pieces back to front, hidden parts under-painted) is
// hung on a skeleton: the whole animal (root) can shift, turn and squash or stretch about its
// feet; the body turns about its pivot and carries the head (which carries the ears), the tail
// (whose tip follows after it), a wing and anything else; legs hang from the body at their hip
// pivots, swing about them, and stand on the ground as long as they reach it. Pieces move in
// whole pixels and turn in steps; a turned piece is read from a copy made eight times larger by
// scale2x (as rig.js does), so its outline stays one clean pixel wide. A frame is drawn back to
// front the way the page prints, then every open edge is inked. With nothing moved the frame is
// exactly craftrig's standing frame.
// LiveBrain is the animal's mind: twelve times a second it layers breathing, blinking, looking
// around, ear twitches and a swaying tail, and on top of those picks things to do, different
// for an animal that walks, hops or perches: walk, trot, sniff, tilt its head, bow to play,
// shake, pounce, chase its tail, sit; hop, leap, and a frog catches a fly and croaks where a
// furry hopper thumps a foot, flicks its ears or its bushy tail and nibbles what it holds; swivel
// and bob its head, stretch a wing, flap up, ruffle, wink, and a butterfly slowly folds and opens
// its wings all the while. Any of them sleeps at night, answers a poke and, asked, shakes its head no.
// Pure functions on typed arrays, no DOM; the same seed gives the same life.
import { makePuppet, shrinkLook, PAD } from './craftrig.js';
import { partMasks, INK, SPRITE } from './craftpage.js';

/**
 * Pages whose animal lies down curled up to sleep though it is not large (a large one on four legs
 * always lies down), with how far its tail turns then, in degrees: up over its back (more than 0)
 * or down along the ground (less).
 */
export const CURLS_UP = { 'oak-chipmunk': 46, 'oak-raccoon': -40 };

/** Poses a second, as the buddies. */
export const RATE = 12;
const INKV = 255;   // an ink pixel in a piece's raster; 0 is clear, c + 1 palette color c
const unhex = (h) => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const DARK = unhex(INK);

// ---------- 2D transforms: [a, b, c, d, e, f] maps (x, y) to (a x + c y + e, b x + d y + f) ----------
const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const T = (x, y) => [1, 0, 0, 1, x, y];
/** A turn of deg degrees (clockwise on screen: a right-facing nose goes down) and a stretch, about a point. */
const about = (p, deg = 0, sx = 1, sy = 1) => {
  if (!deg && sx === 1 && sy === 1) return T(0, 0);
  const r = (deg * Math.PI) / 180; const co = Math.cos(r); const si = Math.sin(r);
  return mul(T(p[0], p[1]), mul([co * sx, si * sx, -si * sy, co * sy, 0, 0], T(-p[0], -p[1])));
};
const whole = (m) => Math.abs(m[0] - 1) < 1e-9 && Math.abs(m[3] - 1) < 1e-9 && Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9;
const step = (v, q) => Math.round((v || 0) / q) * q;

// Scale2x: a raster twice the size with its stairs smoothed and no new values.
function scale2x(src, w, h) {
  const out = new Uint8Array(4 * w * h); const W = 2 * w;
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 1) {
      const E = src[i]; const B = y > 0 ? src[i - w] : 0; const H = y < h - 1 ? src[i + w] : 0; const D = x > 0 ? src[i - 1] : 0; const F = x < w - 1 ? src[i + 1] : 0;
      let e0 = E; let e1 = E; let e2 = E; let e3 = E;
      if (B !== H && D !== F) { if (D === B) e0 = D; if (B === F) e1 = F; if (D === H) e2 = D; if (H === F) e3 = F; }
      const o = 2 * y * W + 2 * x; out[o] = e0; out[o + 1] = e1; out[o + W] = e2; out[o + W + 1] = e3;
    }
  }
  return out;
}
/** A raster eight times the size: what a turned piece is read from. */
function up8(r, w, h) { let c = r; for (let i = 0; i < 3; i += 1) c = scale2x(c, w << i, h << i); return c; }

const kindOf = (role) => (role === 'head' ? 'head' : role === 'ear' ? 'ear' : role === 'tail' ? 'tail' : role === 'tail-tip' ? 'tip' : role === 'wing' ? 'wing' : /^leg/.test(role) ? 'leg' : 'body');

/**
 * A live puppet of a look (pagescan.js lookA or lookB at SPRITE size, or one already cut to
 * `long`) of a template, its long side `long` pixels (48 to 128):
 * { w, h, long, k, moves, anchor, ground, pieces, geom, ... }. w and h are a frame's size: the
 * sprite with room all round for big moves. anchor [x, y] is the frame pixel at the middle of
 * the animal on the ground row it stands on; a mirrored frame's is [w - 1 - x, y]. geom is
 * what a brain needs to know of the body, in pixels of a 128 puppet: each leg's length and
 * where the mouth and the top of the head are, from the anchor (x forward, y down); and what
 * kind of body it is: ears, eyes, tail, wing, bushy (a tail as big as the body), holds (its front
 * legs end well above the ground: arms that hold something), swim (a swimmer's way, craftswim.js STROKES; else null), flutter (wings behind and in front
 * of the body: a butterfly), biped (legs, and none of them back legs), big (a large animal's page,
 * size 'l': on four legs it lies down to sleep), curls (CURLS_UP: a smaller one on four
 * legs that lies down curled up, its head tucked and its tail turned this far; else null), belly (how high the body's lowest row is over the ground).
 */
export function makeLive(look, t, long = SPRITE) {
  const m = partMasks(t, long);
  const lk = look.w === m.w && look.h === m.h ? look : shrinkLook(look, t, long);
  const pup = makePuppet(lk, t, long); const k = long / SPRITE;
  const pad = Math.ceil(long * 0.45); const d = pad - PAD; const W = pup.sw + 2 * pad; const H = pup.sh + 2 * pad;
  const xy = (j) => [(j % pup.w) + d, Math.floor(j / pup.w) + d];
  const pieces = pup.pieces.map((p) => {
    let x0 = W; let y0 = H; let x1 = -1; let y1 = -1;
    const grow = (j) => { const [x, y] = xy(j); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    p.idx.forEach(grow); p.ink.forEach(grow);
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
    x0 -= 1; y0 -= 1; const w = x1 - x0 + 2; const h = y1 - y0 + 2; const r = new Uint8Array(w * h);
    p.idx.forEach((j, i) => { const [x, y] = xy(j); r[(y - y0) * w + x - x0] = p.col[i] + 1; });
    const low = [];
    p.ink.forEach((j) => { const [x, y] = xy(j); r[(y - y0) * w + x - x0] = INKV; low.push(x + 0.5, y + 0.5); });
    const P = m.parts[p.part]; const kind = t.kind === 'home' ? 'body' : kindOf(p.role);
    const pivot = P.pivot ? [P.pivot[0] + pad, P.pivot[1] + pad] : [x0 + w / 2, y0 + h / 2];
    return { id: p.id, role: p.role, kind, x0, y0, w, h, r, r8: null, looks: null, pivot, pts: kind === 'leg' ? Float32Array.from(low) : null, foot: y1 + 1, box: [x0 + 1, y0 + 1, x1, y1] };
  });
  // a tail's tip turns about the middle of where it lies over the base
  pieces.forEach((p, i) => {
    if (p.kind !== 'tip') return;
    const base = pieces.find((q) => q.kind === 'tail' && p.id === `${q.id}-tip`) || pieces[i - 1]; const c = base.pivot;
    let far = 0; const cells = [];
    for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) if (p.r[y * p.w + x]) { const dist = Math.hypot(p.x0 + x + 0.5 - c[0], p.y0 + y + 0.5 - c[1]); cells.push([p.x0 + x + 0.5, p.y0 + y + 0.5, dist]); if (dist > far) far = dist; }
    let near = Infinity; for (const q of cells) near = Math.min(near, q[2]);
    let sx = 0; let sy = 0; let n = 0; for (const q of cells) if (q[2] <= near + 3) { sx += q[0]; sy += q[1]; n += 1; }
    p.pivot = n ? [sx / n, sy / n] : c;
  });
  const ears = pieces.filter((p) => p.kind === 'ear'); ears.forEach((p, i) => { p.n = i; });
  const eyes = pup.eyes.map((e) => ({ piece: e.piece, lid: e.lid + 1, cells: Array.from(e.idx, xy), row: Math.floor(e.row / pup.w) + d, x0: e.x0 + pad, x1: e.x1 + pad }));
  const part = (role) => pieces.find((p) => p.role === role);
  const body = part('body'); const head = part('head');
  const L = {
    w: W, h: H, long, k, pad, moves: t.kind === 'home' ? null : t.moves || 'walk', pal: pup.pal, pieces, eyes, pup,
    bodyAt: body ? body.pivot : [W / 2, H / 2], headAt: head ? head.pivot : [W / 2, H / 2],
    buf: new Uint8Array(W * H), anchor: [W >> 1, H - pad], ground: H - pad, mid: [W / 2, H / 2], slits: false, geom: null,
  };
  // where it stands: the lowest row of the standing animal, and the middle of its width
  const rest = drawLive(L); let x0 = W; let x1 = -1; let low = -1;
  for (let y = 0, j = 3; y < H; y += 1) for (let x = 0; x < W; x += 1, j += 4) if (rest.data[j]) { if (x < x0) x0 = x; if (x > x1) x1 = x; low = y; }
  if (x1 >= 0) { L.anchor = [(x0 + x1) >> 1, low]; L.ground = low + 1; L.mid = [(x0 + x1 + 1) / 2, body ? body.pivot[1] : H / 2]; }
  // a standing animal with a one-pixel slit in it keeps it: slits are only shut on one that has none
  L.slits = !slitsOf(L.buf, W, H).length;
  // a leg that ends well above the ground is an arm: it hangs from the body and is never set down
  const high = Math.max(3, Math.round(8 * k)); for (const p of pieces) if (p.kind === 'leg') p.held = L.ground - p.foot > high;
  const at = pieces.indexOf(body); const wings = pieces.filter((p) => p.kind === 'wing'); wings.forEach((p) => { p.far = at >= 0 && pieces.indexOf(p) < at; });
  const area = (list) => { let a = 0; for (const p of list) a = Math.max(a, (p.box[2] - p.box[0] + 1) * (p.box[3] - p.box[1] + 1)); return a; };
  const tails = pieces.filter((p) => p.kind === 'tail' || p.kind === 'tip'); const legs = pieces.filter((p) => p.kind === 'leg'); const arms = legs.filter((p) => front(p.role));
  const leg = {}; for (const p of pieces) if (p.kind === 'leg') leg[p.role] = Math.max(4, p.foot - p.pivot[1]) / k;
  const hb = head ? head.box : [x0, 0, x1, low];
  L.geom = {
    leg, w: (x1 - x0 + 1) / k, h: (L.ground - (head ? head.box[1] : 0)) / k,
    mouth: [(hb[2] - 0.14 * (hb[2] - hb[0]) - L.anchor[0]) / k, (hb[1] + 0.74 * (hb[3] - hb[1]) - L.ground) / k],
    top: [(hb[2] - 0.3 * (hb[2] - hb[0]) - L.anchor[0]) / k, (hb[1] - L.ground) / k],
    ears: ears.length, eyes: eyes.length, tail: pieces.some((p) => p.kind === 'tail'), wing: wings.length > 0,
    bushy: Boolean(body) && tails.length > 0 && area(tails) > 0.6 * area([body]),
    holds: arms.length > 0 && arms.every((p) => p.held),
    flutter: wings.some((p) => p.far) && wings.some((p) => !p.far),
    biped: legs.length > 0 && !legs.some((p) => back(p.role)),
    swim: t.swim || null, big: t.size === 'l', curls: CURLS_UP[t.id] ?? null, belly: body ? Math.max(0, L.ground - 1 - Math.max(...pieces.filter((p) => p.role === 'body').map((p) => p.box[3]))) / k : 0,
  };
  return L;
}

// The clear pixels with animal on both sides, left and right or above and below.
function slitsOf(buf, w, h) {
  const list = [];
  for (let y = 1; y < h - 1; y += 1) for (let x = 1, j = y * w + 1; x < w - 1; x += 1, j += 1) if (!buf[j] && ((buf[j - 1] && buf[j + 1]) || (buf[j - w] && buf[j + w]))) list.push(j);
  return list;
}

// A head's raster with its eyes as asked: 'open', 'half' (the lid halfway down) or 'shut' (the
// head's color over the eye and a line across its middle), one word for all or one for each eye.
function headLook(L, at, eyes) {
  const p = L.pieces[at]; const mine = L.eyes.map((e, i) => (e.piece === at ? (Array.isArray(eyes) ? eyes[i] : eyes) || 'open' : 'open'));
  if (mine.every((s) => s === 'open')) return p;
  const key = mine.join(); p.looks = p.looks || new Map();
  if (!p.looks.has(key)) {
    const r = Uint8Array.from(p.r);
    L.eyes.forEach((e, i) => {
      if (e.piece !== at || mine[i] === 'open') return;
      const shut = mine[i] !== 'half';
      for (const [x, y] of e.cells) { const u = x - p.x0; const v = y - p.y0; if (u < 0 || v < 0 || u >= p.w || v >= p.h || !r[v * p.w + u]) continue; if (shut || y < e.row) r[v * p.w + u] = e.lid; }
      if (shut) for (let x = e.x0; x <= e.x1; x += 1) { const u = x - p.x0; const v = e.row - p.y0; if (u >= 0 && v >= 0 && u < p.w && v < p.h) r[v * p.w + u] = INKV; }
    });
    p.looks.set(key, { ...p, r, r8: null, looks: null });
  }
  return p.looks.get(key);
}

const NONE = {};
/**
 * One frame of a live puppet in a pose: { w, h, data, anchor } with data RGBA bytes, clear
 * outside the animal, and anchor the frame pixel that stands on the ground. A pose (every field
 * may be left out; shifts are pixels of a 128 puppet and scale with the puppet, turns are degrees):
 *   root: { dx, dy, rot, sx, sy, mid }: the whole animal; it turns and stretches about its feet,
 *     or about its middle with mid (in the air);
 *   body: { dx, dy, rot, sx, sy } (it carries what hangs on it along, but legs keep their own size);
 *   head: { dx, dy, rot } on the body; ears: [rot, rot] on the head;
 *   tail: rot; tip: rot (against the tail); tails: [sx, sy], the tail and its tip stretched about the
 *     tail's pivot (sx 0.5: swung toward you, half as long); wing: { dx, dy, rot, sx, sy, far, fsx, fsy }: every
 *     wing part turns and stretches about its pivot (sx 0.5: folded to half its width), a wing behind the
 *     body turned by far more, and stretched by fsx, fsy in place of sx, sy when they are given;
 *   legs: { role: { dx, dy, rot, lift, sx, sy } }: a leg hangs from the body at its hip; on the ground it
 *     is set down on the ground row whatever the body does (it slides up under the body, or
 *     reaches down a little), then lifted by lift; an arm (a leg that ends well above the ground)
 *     just hangs from the body;
 *   tucked: true when all but the body is out of sight (a hermit crab in its shell);
 *   air: true when the animal is off the ground (legs hang as posed); eyes: 'open', 'half' or
 *   'shut', or one of those for each eye; flip: true to face the other way.
 * The same puppet and pose always give the same bytes.
 */
export function drawLive(L, pose = NONE) {
  const { w: W, h: H, k, buf, pieces } = L; buf.fill(0);
  const px = (v) => { const a = Math.abs(v || 0); return a < 0.5 ? 0 : Math.sign(v) * Math.max(1, Math.round(a * k)); };
  const rt = pose.root || NONE; const bd = pose.body || NONE; const hd = pose.head || NONE; const wg = pose.wing || NONE; const turn = L.long >= 90 ? 3 : 5;
  const R = mul(T(px(rt.dx), px(rt.dy)), about(rt.mid ? L.mid : [L.anchor[0] + 0.5, L.ground], step(rt.rot, 2), step(rt.sx ?? 1, 0.02) || 1, step(rt.sy ?? 1, 0.02) || 1));
  const B = mul(T(px(bd.dx), px(bd.dy)), about(L.bodyAt, step(bd.rot, 2), step(bd.sx ?? 1, 0.02) || 1, step(bd.sy ?? 1, 0.02) || 1));
  // a leg hung from the body at its hip and turned, and how far its foot then is above its ground row
  const reach = Math.max(1, Math.round(3 * k));
  const hang = (p) => {
    const lg = pose.legs?.[p.role] || NONE; const h = p.pivot;
    const hx = Math.round(B[0] * h[0] + B[2] * h[1] + B[4] - h[0]); const hy = Math.round(B[1] * h[0] + B[3] * h[1] + B[5] - h[1]);
    const M = mul(R, mul(T(hx + px(lg.dx), hy + px(lg.dy)), about(h, step(lg.rot, 1), step(lg.sx ?? 1, 0.05) || 1, step(lg.sy ?? 1, 0.05) || 1)));
    let low = -Infinity; const q = p.pts;
    for (let i = 0; i < q.length; i += 2) { const y = M[1] * q[i] + M[3] * q[i + 1] + M[5]; if (y > low) low = y; }
    return [M, Math.round(p.foot - 0.5 - low), lg];
  };
  const Hd = mul(B, mul(T(px(hd.dx), px(hd.dy)), about(L.headAt, step(hd.rot, turn))));
  let Tl = B;
  for (let at = 0; at < pieces.length; at += 1) {
    let p = pieces[at]; let M; if (pose.tucked && p.kind !== 'body') continue;
    if (p.kind === 'head') { M = mul(R, Hd); if (pose.eyes && pose.eyes !== 'open') p = headLook(L, at, pose.eyes); }
    else if (p.kind === 'ear') M = mul(R, mul(Hd, about(p.pivot, step(pose.ears?.[p.n], turn))));
    else if (p.kind === 'tail') { Tl = mul(B, about(p.pivot, step(pose.tail, turn), step(pose.tails?.[0] ?? 1, 0.05) || 1, step(pose.tails?.[1] ?? 1, 0.05) || 1)); M = mul(R, Tl); }
    else if (p.kind === 'tip') M = mul(R, mul(Tl, about(p.pivot, step(pose.tip, turn))));
    else if (p.kind === 'wing') M = mul(R, mul(B, mul(T(px(wg.dx), px(wg.dy)), about(p.pivot, step((wg.rot || 0) + (p.far ? wg.far || 0 : 0), turn), step((p.far ? wg.fsx : null) ?? wg.sx ?? 1, 0.05) || 1, step((p.far ? wg.fsy : null) ?? wg.sy ?? 1, 0.05) || 1))));
    else if (p.kind === 'leg') {
      const [m, up, lg] = hang(p); M = m;
      if (!pose.air && !p.held) M = mul(T(0, Math.min(up, reach) - px(lg.lift)), M);
    } else M = mul(R, B);
    if (whole(M)) stamp(buf, W, H, p, Math.round(M[4]), Math.round(M[5]));
    else { if (!p.r8) p.r8 = up8(p.r, p.w, p.h); turned(buf, W, H, p, M); }
  }
  // every edge of the animal left with no outline gets one
  const edge = [];
  for (let y = 0, j = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1, j += 1) {
      const v = buf[j]; if (!v || v === INKV) continue;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || !buf[j - 1] || !buf[j + 1] || !buf[j - W] || !buf[j + W]) edge.push(j);
    }
  }
  for (const j of edge) buf[j] = INKV;
  // and a one-pixel slit between two pieces is shut with ink
  if (L.slits) for (const j of slitsOf(buf, W, H)) buf[j] = INKV;
  const data = new Uint8ClampedArray(W * H * 4); const pal = L.pal; const flip = !!pose.flip;
  for (let y = 0, j = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1, j += 1) {
      const v = buf[j]; if (!v) continue;
      const c = v === INKV ? DARK : pal[v - 1]; const o = 4 * (flip ? y * W + W - 1 - x : j);
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
    }
  }
  return { w: W, h: H, data, anchor: [flip ? W - 1 - L.anchor[0] : L.anchor[0], L.anchor[1]] };
}

// A piece moved by whole pixels: its raster as it is.
function stamp(buf, W, H, p, dx, dy) {
  const { w, h, r } = p; const X = p.x0 + dx; const Y = p.y0 + dy;
  for (let y = Math.max(0, -Y); y < h && Y + y < H; y += 1) {
    let i = y * w + Math.max(0, -X); let j = (Y + y) * W + Math.max(0, X);
    for (let x = Math.max(0, -X); x < w && X + x < W; x += 1, i += 1, j += 1) if (r[i]) buf[j] = r[i];
  }
}
// A piece turned or stretched: every frame pixel it covers reads the piece's 8x raster at its own middle.
function turned(buf, W, H, p, M) {
  const { w, h, r8 } = p; const w8 = w * 8; const h8 = h * 8;
  const det = M[0] * M[3] - M[1] * M[2]; if (Math.abs(det) < 1e-6) return;
  const a = M[3] / det; const b = -M[1] / det; const c = -M[2] / det; const dd = M[0] / det; const e = -(a * M[4] + c * M[5]); const f = -(b * M[4] + dd * M[5]);
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [u, v] of [[p.x0, p.y0], [p.x0 + w, p.y0], [p.x0, p.y0 + h], [p.x0 + w, p.y0 + h]]) {
    const x = M[0] * u + M[2] * v + M[4]; const y = M[1] * u + M[3] * v + M[5];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
  const a8 = a * 8; const b8 = b * 8;
  for (let y = y0; y <= y1; y += 1) {
    let u = (a * (x0 + 0.5) + c * (y + 0.5) + e - p.x0) * 8; let v = (b * (x0 + 0.5) + dd * (y + 0.5) + f - p.y0) * 8;
    for (let x = x0, j = y * W + x0; x <= x1; x += 1, j += 1, u += a8, v += b8) {
      if (u < 0 || v < 0 || u >= w8 || v >= h8) continue;
      const s = r8[(v | 0) * w8 + (u | 0)]; if (s) buf[j] = s;
    }
  }
}

// ---------- little effects: z's, hearts, a fly, a tongue ----------

const GLYPH = {
  z: ['###', '.#.', '###'], Z: ['####', '..#.', '.#..', '####'], heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  bang: ['##', '##', '##', '..', '##'], note: ['#..', '.#.', '.#.', '#..'], fly: ['#'],
  bubble: ['.##.', '#..#', '#..#', '.##.'], bub: ['.#.', '#.#', '.#.'],
};
const TINT = { z: [255, 255, 255], Z: [255, 255, 255], heart: [232, 82, 122], bang: [255, 196, 46], note: [70, 120, 70], bubble: [214, 240, 250], bub: [214, 240, 250], fly: DARK, wing: [120, 140, 176], tongue: [232, 96, 126] };
/**
 * The pixels of a pose's effects (pose.fx: [{ kind, x, y }], with x2, y2 for a tongue; pixels of
 * a 128 puppet from the anchor, x forward and y down) as a flat list [x, y, r, g, b, ...] in
 * frame pixels, for the frame drawLive gives for the same pose. They may lie outside the frame.
 */
export function fxPixels(L, pose) {
  const out = []; const k = L.k; const dir = pose.flip ? -1 : 1; const ax = pose.flip ? L.w - 1 - L.anchor[0] : L.anchor[0]; const s = Math.max(1, Math.round(2 * k));
  const dot = (x, y, c, n = s) => { for (let b = 0; b < n; b += 1) for (let a = 0; a < n; a += 1) out.push(x + a, y + b, c[0], c[1], c[2]); };
  for (const f of pose.fx || []) {
    const X = Math.round(ax + dir * f.x * k); const Y = Math.round(L.ground + f.y * k);
    if (f.kind === 'tongue') {
      const X2 = Math.round(ax + dir * f.x2 * k); const Y2 = Math.round(L.ground + f.y2 * k); const n = Math.max(1, Math.abs(X2 - X), Math.abs(Y2 - Y));
      for (let i = 0; i <= n; i += 1) dot(Math.round(X + ((X2 - X) * i) / n), Math.round(Y + ((Y2 - Y) * i) / n), TINT.tongue, s + 1);
      continue;
    }
    if (f.kind === 'fly') { dot(X - s - 1, Y - (f.up ? s : 0), TINT.wing, s + 1); dot(X + s, Y - (f.up ? 0 : s), TINT.wing, s + 1); dot(X, Y, TINT.fly, s + 1); continue; }
    const g = GLYPH[f.kind]; if (!g) continue;
    const gw = g[0].length;
    g.forEach((row, v) => [...row].forEach((ch, u) => { if (ch === '#') dot(X + (dir < 0 ? gw - 1 - u : u) * s - ((gw * s) >> 1), Y + (v - g.length) * s, TINT[f.kind]); }));
  }
  return out;
}

// ---------- the brain ----------

export function rand(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const blank = () => ({ root: { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, mid: false }, body: { dx: 0, dy: 0, rot: 0 }, head: { dx: 0, dy: 0, rot: 0 }, ears: [0, 0], tail: 0, tip: 0, wing: { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, far: 0 }, legs: {}, eyes: 'open', air: false, lift: 0, flip: false, fx: [] });
export const sm = (u) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
/** 0 to 1 over the first `a` ticks of N, back to 0 over the last `r`. */
export const env = (n, N, a, r) => sm(Math.min((n + 1) / a, (N - 1 - n) / r, 1));
export const wave = (n, period) => Math.sin((2 * Math.PI * n) / period);
const front = (role) => /^leg-f/.test(role);
const smooth = (g) => !g.ears;   // a frog: no ears to flick
const fourLegs = (g) => !g.biped;   // not a bird that walks: it cannot bow, pounce or sit on its haunches
/** Does it lie down to sleep: a big animal on four legs, or one that curls up (geom.curls). */
const lies = (g) => (g.big || g.curls != null) && fourLegs(g);
const back = (role) => /^leg-b/.test(role);
export const leg = (p, role) => { if (!p.legs[role]) p.legs[role] = { dx: 0, dy: 0, rot: 0, lift: 0 }; return p.legs[role]; };
export const eachLeg = (b, p, fn) => { for (const role of Object.keys(b.g.leg)) fn(leg(p, role), role, b.g.leg[role]); };

// Walking legs: each foot stands for half a round, going back along the ground exactly as fast
// as the animal goes forward (so it does not skate), then lifts and swings forward. o: { N ticks
// a round, A how far a foot reaches fore and aft, h how high it lifts }. Sets how far the animal goes.
function gait(b, p, n, o) {
  eachLeg(b, p, (l, role, len) => {
    const ph = (/f$/.test(role) ? 0.5 : 0) + (back(role) ? o.lag ?? 0.5 : 0); const u = (((n / o.N + ph) % 1) + 1) % 1; let x; let up = 0;
    if (u < 0.5) x = o.A * (1 - 4 * u); else { const s = (u - 0.5) * 2; x = o.A * (2 * sm(s) - 1); up = o.h * Math.sin(Math.PI * s); }
    l.rot = (-Math.asin(Math.max(-0.9, Math.min(0.9, x / len))) * 180) / Math.PI; l.lift = up;
  });
  b.go = (4 * o.A) / o.N;
}
// How far a walking foot reaches fore and aft: under half a leg, so long legs stride out.
const stride = (b) => { const l = Object.values(b.g.leg); return Math.max(10, Math.min(16, (0.42 * l.reduce((a, v) => a + v, 0)) / Math.max(1, l.length))); };
// A jump: it ducks for o.C ticks, flies for o.A (o.H high, o.D far, nose up by o.tilt and then
// down), lands squashed for o.L. Returns 'duck', 'air', 'land' or 'done' with how far through.
function jump(b, p, n, o) {
  if (n < o.C) { const c = sm((n + 1) / o.C); p.root.sy = 1 - o.squash * c; p.root.sx = 1 + 0.5 * o.squash * c; return ['duck', c]; }
  if (n < o.C + o.A) {
    const a = (n - o.C + 1) / (o.A + 1); p.air = true; p.lift = o.H * 4 * a * (1 - a); b.go = o.D / o.A;
    p.root.mid = true; p.root.rot = -o.tilt * Math.cos(Math.PI * a); if (a < 0.4) { p.root.sy = 1.06; p.root.sx = 0.96; }
    return ['air', a];
  }
  if (n < o.C + o.A + o.L) { const l = 1 - (n - o.C - o.A) / o.L; p.root.sy = 1 - 1.3 * o.squash * l; p.root.sx = 1 + 0.7 * o.squash * l; return ['land', 1 - l]; }
  return ['done', 1];
}

/**
 * What an animal can do. Each: for (which ways of moving), w (how often it is picked), N (ticks:
 * a number, [from, to] or a function of the brain's dice), cool (ticks before it is picked again), far (pixels of a 128 puppet it
 * needs ahead of it), key (the tick that shows it best), still (the head is not left to look
 * about), needs (a test of the puppet's geom: the act is only for bodies that pass it), and run(b, p, n, N, v): pose p at tick n, with v the act's own notes.
 */
export const ACTS = {
  idle: { for: 'all', w: 3, N: [10, 26], cool: 0, key: 4, run() {} },
  slowblink: { for: 'all', w: 1.2, N: 16, cool: 60, key: 7, run(b, p, n) { p.eyes = n < 3 || n > 12 ? 'half' : 'shut'; p.head.dy += n >= 3 && n <= 12 ? 1 : 0; } },

  walk: {
    for: 'walk', w: 5, N: (r) => 10 * (2 + Math.floor(r() * 3)), cool: 0, far: 170, key: 5, moves: true,
    run(b, p, n) {
      // a stride as long as the legs allow; the body sinks a pixel as the feet land spread, the head a beat after
      gait(b, p, n, { N: 10, A: stride(b), h: 6, lag: 0.25 }); const i = n % 5;
      p.body.dy += i === 0 || i === 4 ? 2 : 0; p.head.dy += i === 1 ? 1 : 0; p.tip += n % 10 < 5 ? 5 : -5;
      if (b.g.biped) { p.head.dx += i === 1 || i === 2 ? 3 : i === 4 ? -2 : 0; p.wing.rot += i === 0 ? 5 : 0; }   // a bird: the head darts on and waits for the body
      else p.head.rot += i < 2 ? 2 : -2;
    },
  },
  trot: {
    for: 'walk', w: 3, N: (r) => 6 * (3 + Math.floor(r() * 3)), cool: 40, far: 250, key: 4, moves: true,
    run(b, p, n) { gait(b, p, n, { N: 6, A: 12, h: 6, lag: 0.5 }); p.root.dy -= n % 3 === 1 ? 2 : n % 3 === 2 ? 1 : 0; p.head.dy += n % 3 === 2 ? 1 : 0; p.head.rot -= 4; p.ears = [14, 14]; p.tail += 14; p.tip += n % 3 === 0 ? 10 : 0; },
  },
  sniff: {
    for: 'walk', w: 3, N: 30, cool: 70, key: 14, still: true,
    run(b, p, n, N) { const e = env(n, N, 5, 5); const nod = n % 4 < 2 ? 0 : 7; p.head.rot = e * (38 + nod); p.head.dy += 6 * e; p.head.dx += 3 * e; p.body.rot += 6 * e; p.body.dy += 2 * e; p.tail -= 12 * e; p.ears = [-8 * e, -8 * e]; },
  },
  tilt: {
    for: 'walk', w: 3, N: 26, cool: 60, key: 8, still: true,
    run(b, p, n, N) { const e = env(n, N, 2, 3); const side = n < 14 ? -1 : 1; const turn = n === 13 || n === 14 ? 0.3 : 1; p.head.rot = side * (side < 0 ? 20 : 14) * e * turn; p.head.dy -= 1 * e; p.ears = [-14 * e, -10 * e]; p.tail -= 8 * e; },
  },
  bow: {
    for: 'walk', w: 2.5, N: 30, cool: 90, key: 14, still: true, needs: fourLegs,
    run(b, p, n, N) {
      const e = env(n, N, 4, 4); p.body.rot += 16 * e; p.body.dy += 5 * e; eachLeg(b, p, (l, role) => { if (front(role)) l.rot = -64 * e; });
      p.head.rot = -20 * e; p.head.dy += 1 * e; p.tail += -16 * e + (e > 0.9 ? 16 * (n % 2 ? 1 : -1) : 0); p.tip += e > 0.9 ? 12 * (n % 2 ? -1 : 1) : 0; p.ears = [-10 * e, -10 * e];
      if (e > 0.9 && n % 6 < 2) p.root.dy -= 1;
    },
  },
  shake: {
    for: 'walk', w: 2, N: 16, cool: 100, key: 6, still: true,
    run(b, p, n, N) { const e = env(n, N, 2, 3); const s = n % 2 ? 1 : -1; p.head.rot = 15 * s * e; p.body.rot += -4 * s * e; p.root.dx += s * e; p.ears = [-20 * s * e, 20 * s * e]; p.tail = -24 * s * e; p.tip = 22 * s * e; p.eyes = e > 0.5 ? 'shut' : p.eyes; },
  },
  pounce: {
    for: 'walk', w: 2.5, N: 23, cool: 110, far: 110, key: 9, still: true, needs: fourLegs,
    run(b, p, n) {
      if (n < 6) {   // down on its haunches, eyes on the spot, a wiggle
        const c = sm((n + 1) / 4); p.body.dy += 6 * c; p.body.rot += -5 * c; p.head.rot = 12 * c; p.head.dy += 2 * c; p.tail -= 16 * c; p.ears = [-12 * c, -12 * c]; if (n >= 2) p.root.dx += n % 2 ? 1 : -1;
      } else if (n < 14) {   // up, over and down nose first
        const a = (n - 5) / 9; p.air = true; p.lift = 50 * 4 * a * (1 - a); b.go = 9; p.root.mid = true; p.root.rot = -42 * Math.cos(Math.PI * a) + 6;
        eachLeg(b, p, (l, role) => { l.rot = front(role) ? -30 - 25 * a : 50 - 30 * a; }); p.head.rot = 8 * (2 * a - 1); p.tail = 26 - 30 * a; p.tip = 16; p.ears = [16, 16];
      } else if (n < 19) {   // nose in the grass, tail up
        const l = n - 14; p.body.rot += 20; p.body.dy += 5; eachLeg(b, p, (lg, role) => { if (front(role)) lg.rot = -56; }); p.head.rot = 30 + (l % 2 ? 6 : 0); p.head.dy += 5; p.head.dx += 2; p.tail = -22 + (l % 2 ? 14 : -6); p.ears = [-6, -6]; if (!l) { p.root.sy = 0.94; p.root.sx = 1.04; }
      } else { const e = 1 - (n - 18) / 5; p.body.rot += 20 * e; p.body.dy += 5 * e; eachLeg(b, p, (lg, role) => { if (front(role)) lg.rot = -56 * e; }); p.head.rot = 30 * e; p.head.dy += 5 * e; }
    },
  },
  chase: {
    for: 'walk', w: 1.5, N: 22, cool: 140, key: 7, still: true, needs: fourLegs,
    run(b, p, n, N) {
      const e = env(n, N, 2, 3); const j = n % 4; if (n > 0 && j === 0 && n <= 16) b.facing = -b.facing;
      p.body.rot += 6 * e; p.head.rot = 26 * e; p.head.dx -= 3 * e; p.head.dy += 3 * e; p.tail = (j < 2 ? 30 : 12) * e; p.tip = (j < 2 ? 20 : -16) * e; p.root.dx += (j - 1.5) * 2 * e; if (j === 0) { p.root.sx = 0.9; p.root.dy -= 2 * e; }
      eachLeg(b, p, (l, role) => { const s = (/f$/.test(role) ? 1 : -1) * (j % 2 ? 1 : -1); l.rot = 16 * s * e; l.lift = s > 0 ? 3 * e : 0; });
    },
  },
  sit: {
    for: 'walk', w: 2, N: [36, 48], cool: 120, key: 16, still: false, needs: fourLegs,
    run(b, p, n, N) {
      const e = env(n, N, 6, 6); p.body.rot += -26 * e; p.body.dy += 9 * e; p.body.dx -= 2 * e;
      eachLeg(b, p, (l, role) => { if (back(role)) { l.rot = -72 * e; l.dx = 2 * e; } else l.rot = 5 * e; });
      p.head.rot += 22 * e; p.head.dy += 1 * e; p.tail += 10 * e;
    },
  },
  // a bird on two legs: a wing lifted and the beak run through its feathers
  preen: {
    for: 'walk', w: 3, N: 30, cool: 80, key: 14, still: true, needs: (g) => g.biped && g.wing,
    run(b, p, n, N) { const e = env(n, N, 5, 5); const nib = e > 0.9 && n % 4 < 2 ? 1 : 0; p.wing.rot = 30 * e; p.wing.dy -= 2 * e; p.head.rot = (22 + 6 * nib) * e; p.head.dx -= 4 * e; p.head.dy += (3 + nib) * e; p.body.rot += -3 * e; if (e > 0.9 && n % 8 > 5) p.eyes = 'shut'; },
  },

  hop: {
    for: 'hop', w: 5, N: 12, cool: 0, far: 34, key: 5, still: true,
    run(b, p, n) { hopPose(b, p, n, { C: 3, A: 5, L: 3, H: 18, D: 30, tilt: 12, squash: 0.12 }); },
  },
  leap: {
    for: 'hop', w: 2.5, N: 19, cool: 60, far: 90, key: 8, still: true,
    run(b, p, n) { hopPose(b, p, n, { C: 5, A: 8, L: 4, H: 52, D: 84, tilt: 26, squash: 0.2 }); },
  },
  flycatch: {
    for: 'hop', w: 3, N: 34, cool: 90, key: 19, still: true, needs: smooth,
    run(b, p, n) {
      const m = b.g.mouth; const at = (i) => [m[0] + 44 + 12 * Math.cos(i * 0.9) + (i > 12 ? -6 : 0), m[1] - 30 + 10 * Math.sin(i * 1.5) + (i > 12 ? 8 : 0)];
      if (n < 18) { const f = at(n); p.fx.push({ kind: 'fly', x: f[0], y: f[1], up: n % 2 }); p.head.rot = -6 + (f[1] - m[1] + 30) * 0.5; p.head.dx += f[0] > m[0] + 44 ? 1 : 0; if (n > 13) { p.root.sy = 0.95; p.root.sx = 1.03; } }
      else if (n < 21) { const f = at(17); const u = n === 20 ? 0.45 : 1; const tip = [m[0] + (f[0] - m[0]) * u, m[1] + (f[1] - m[1]) * u]; p.fx.push({ kind: 'tongue', x: m[0], y: m[1], x2: tip[0], y2: tip[1] }, { kind: 'fly', x: tip[0], y: tip[1], up: 0 }); p.head.rot = -12; p.root.sx = 0.97; p.root.sy = 1.05; }
      else if (n < 28) { p.eyes = 'shut'; p.head.dy += n % 3 === 0 ? 2 : 1; p.root.sy = n < 24 ? 0.94 : 1; p.root.sx = n < 24 ? 1.04 : 1; }
      else p.eyes = 'half';
    },
  },
  croak: {
    for: 'hop', w: 2.5, N: 21, cool: 70, key: 8, still: true, needs: smooth,
    run(b, p, n) { const u = Math.max(0, wave(n, 7)); p.root.sx = 1 + 0.1 * u; p.root.sy = 1 + 0.04 * u; p.head.rot = -8 * u; p.head.dy -= 1 * u; if (u > 0.7) p.fx.push({ kind: 'note', x: b.g.mouth[0] + 14, y: b.g.mouth[1] + 2 }, { kind: 'note', x: b.g.mouth[0] + 21, y: b.g.mouth[1] + 4 }); },
  },
  peer: {
    for: 'hop', w: 2, N: 24, cool: 40, key: 6, still: true,
    run(b, p, n, N) { const e = env(n, N, 3, 3); p.head.rot = (n < 12 ? -12 : 8) * e; p.head.dx += (n < 12 ? -1 : 2) * e; p.body.rot += (n < 12 ? -3 : 2) * e; },
  },
  // a furry hopper: a back foot drummed on the ground, ears up
  thump: {
    for: 'hop', w: 2.5, N: 22, cool: 70, key: 7, still: true, needs: (g) => g.ears > 0,
    run(b, p, n, N) {
      const e = env(n, N, 2, 3); const i = n % 5; const hit = i === 3 && n < 19;
      eachLeg(b, p, (l, role) => { if (back(role) && i < 3 && n < 18) { l.lift = 5; l.rot = -12; } });
      p.ears = [-12 * e, -8 * e]; p.head.rot = -8 * e; p.head.dy -= 1 * e; p.tail -= 14 * e;
      if (hit) { p.root.sy = 0.95; p.root.sx = 1.03; p.body.dy += 1; }
    },
  },
  earflick: {
    for: 'hop', w: 2.5, N: 22, cool: 60, key: 5, still: true, needs: (g) => g.ears > 0,
    run(b, p, n, N) { const e = env(n, N, 2, 3); const s = n % 4 < 2 ? 1 : -1; const t = (n + 2) % 4 < 2 ? 1 : -1; p.ears = [(8 + 20 * s) * e, (8 + 20 * t) * e]; p.head.rot = (n < 11 ? -10 : 8) * e; p.head.dy -= n % 4 === 0 ? 1 : 0; },
  },
  // a bushy tail flicked in two quick bursts
  flick: {
    for: 'hop', w: 3, N: 24, cool: 60, key: 4, still: true, needs: (g) => g.ears > 0 && g.bushy,
    run(b, p, n, N) { const e = env(n, N, 2, 3); const on = n % 12 < 8; const s = on ? (n % 4 < 2 ? 1 : -0.4) : 0; p.tail = 12 * s * e; p.tip = 28 * s * e; p.body.rot += on && n % 4 < 2 ? -2 : 0; p.head.rot = -8 * e; p.ears = [-8 * e, -8 * e]; },
  },
  // what it holds in its paws lifted to its mouth and nibbled
  nibble: {
    for: 'hop', w: 3, N: 30, cool: 70, key: 12, still: true, needs: (g) => g.ears > 0 && g.holds,
    run(b, p, n, N) {
      const e = env(n, N, 5, 5); const bite = e > 0.9 && n % 2 ? 1 : 0;
      eachLeg(b, p, (l, role) => { if (front(role)) { l.rot = -22 * e; l.dy = -2 * e - bite; } });
      p.head.rot = 12 * e; p.head.dy += 1 * e + bite; p.ears = [10 * e, 10 * e]; if (e > 0.9 && n % 8 > 5) p.eyes = 'half';
    },
  },

  swivel: {
    for: 'perch', w: 4, N: 34, cool: 30, key: 19, still: true,
    run(b, p, n) { const to = n < 12 ? -36 : n < 24 ? 32 : 0; const from = n < 12 ? 0 : n < 24 ? -36 : 32; const i = n < 12 ? n : n < 24 ? n - 12 : n - 24; const r = i === 0 ? (from + to) / 2 : to + (i === 1 ? (to - from) * 0.12 : 0); p.head.rot = r; p.head.dx += -r / 9; p.body.dx += r > 20 ? -1 : r < -20 ? 1 : 0; if (i === 5 || i === 6) p.eyes = 'shut'; },
  },
  bob: {
    for: 'perch', w: 3, N: 28, cool: 40, key: 3, still: true,
    run(b, p, n, N) { const e = env(n, N, 1, 2); const i = n % 7; const side = Math.floor(n / 7) % 2 ? 1 : -1; const s = side * (i === 0 ? 0.4 : 1) * e; p.head.dx += 6 * s; p.head.rot = -7 * s; p.body.dx += 1 * s; p.head.dy += i < 2 ? 1 : 0; },
  },
  wing: {
    for: 'perch', w: 3, N: 30, cool: 80, key: 13, still: true,
    run(b, p, n, N) { const e = env(n, N, 6, 6); p.wing.rot = 58 * e + (e > 0.95 ? (n % 2 ? 4 : 0) : 0); p.wing.dy -= 2 * e; p.body.rot += 5 * e; p.head.rot = -10 * e; p.head.dx += 2 * e; p.tail -= 14 * e; if (e > 0.95 && n % 8 > 5) p.eyes = 'shut'; },
  },
  flap: {
    for: 'perch', w: 2.5, N: 18, cool: 90, key: 7, still: true,
    run(b, p, n) {
      const [ph, u] = jump(b, p, n, { C: 3, A: 9, L: 3, H: 16, D: 0, tilt: 0, squash: 0.1 }); b.go = 0;
      if (ph === 'duck') p.wing.rot = 14 * u;
      if (ph === 'air') { p.root.sy = 1; p.root.sx = 1; p.wing.rot = n % 2 ? 66 : 8; p.wing.dy -= n % 2 ? 3 : 0; p.head.rot = -8; p.head.dy -= 1; p.tail = n % 2 ? -14 : 10; eachLeg(b, p, (l) => { l.dy = 3; l.rot = 10; }); }
      if (ph === 'land') { p.wing.rot = 20 * (1 - u); p.head.dy += 2 * (1 - u); }
    },
  },
  ruffle: {
    for: 'perch', w: 2.5, N: 18, cool: 80, key: 6, still: true,
    run(b, p, n, N) { const e = env(n, N, 3, 4); const s = n % 2 ? 1 : -1; p.root.sx = 1 + 0.08 * e; p.root.sy = 1 + 0.03 * e; p.root.rot = 3 * s * e; p.wing.rot = (12 + 8 * s) * e; p.head.rot = -11 * s * e; p.tail = 16 * s * e; if (e > 0.4) p.eyes = 'shut'; },
  },
  wink: {
    for: 'perch', w: 2, N: 16, cool: 100, key: 7, still: true,
    run(b, p, n, N) { const e = env(n, N, 2, 3); p.head.rot = -16 * e; p.head.dx += 2 * e; if (n >= 4 && n <= 10) p.eyes = b.g.eyes > 1 ? ['open', 'shut'] : 'shut'; },
  },

  // asleep: sunk down, head low, eyes shut, slow breath and z's, for as long as it is night
  sleep: {
    for: 'none', N: Infinity, key: 30, still: true, quiet: true,
    run(b, p, n) {
      const e = sm((n + 1) / 8); const br = wave(n, 44) > 0 ? 1 : 0; const lag = wave(n - 3, 44) > 0 ? 1 : 0; p.eyes = n < 3 ? 'half' : 'shut';
      if (b.kind === 'hop') { p.root.sy = 1 - 0.08 * e + 0.04 * br * e; p.root.sx = 1 + 0.04 * e; p.head.dy += 2 * e; p.head.rot = 5 * e; }
      else if (b.kind === 'perch') { p.root.sx = 1 + 0.04 * e + 0.02 * br; p.body.dy += 2 * e - br * e; p.head.dy += 4 * e - lag * e; p.head.rot = 9 * e; p.wing.rot = b.g.flutter ? 50 * e : 4 * br * e; }
      else if (lies(b.g)) {   // a big animal on four legs lies down: its belly on the ground, front paws out, back legs tucked under; a curling one tucks its head and tail in too
        const c = b.g.curls == null ? 0 : 1; const tail = b.g.curls ?? 16;
        p.body.dy += b.g.belly * e - br * e; p.head.rot = (12 + 16 * c) * e; p.head.dy += (2 + 3 * c) * e - lag * e; p.head.dx -= 2 * c * e; p.tail = tail * e; p.tip = (tail > 16 ? 34 : c ? 0 : 10) * e; p.ears = [16 * e, 16 * e];
        eachLeg(b, p, (l, role) => { l.rot = (front(role) ? -80 : -40) * e; });
      } else { p.body.dy += 4 * e - br * e; p.head.rot = 24 * e; p.head.dy += 5 * e - lag * e; p.head.dx += 1 * e; p.tail = 16 * e; p.tip = 10 * e; p.ears = [16 * e, 16 * e]; }
      if (n > 8) { const t = b.g.top; for (const [kind, o] of [['z', 0], ['Z', 0.5]]) { const u = (n / 30 + o) % 1; p.fx.push({ kind, x: t[0] + 8 + 10 * u + 2 * Math.sin(u * 9), y: t[1] + 6 - 22 * u }); } }
    },
  },
  wake: {
    for: 'none', N: 14, key: 5, still: true, quiet: true,
    run(b, p, n, N) {
      const e = env(n, N, 3, 4); p.root.sy = 1 + 0.06 * e; p.root.sx = 1 - 0.03 * e; p.head.rot = -14 * e; p.eyes = n < 4 ? 'shut' : n < 9 ? 'half' : 'open'; p.tail -= 14 * e; p.ears = [-10 * e, -10 * e]; p.wing.rot = 16 * e;
      if (lies(b.g)) { const u = 1 - sm((n + 1) / 6); p.body.dy += b.g.belly * u; eachLeg(b, p, (l, role) => { l.rot = (front(role) ? -80 : -40) * u; }); }   // getting up from lying down
    },
  },
  // a quick no: the head shaken side to side (a wrong guess in a "copy me" trick)
  no: {
    for: 'none', N: 10, key: 3, still: true,
    run(b, p, n, N) { const e = env(n, N, 1, 2); const s = n % 4 < 2 ? 1 : -1; p.head.rot = 16 * s * e; p.head.dx += s * e; p.ears = [-12 * e, -12 * e]; },
  },
  // poked: two happy hops with hearts, or a startled jump
  happy: {
    for: 'none', N: 20, key: 3, still: true,
    run(b, p, n) {
      const up = n < 12 ? Math.abs(Math.sin((Math.PI * (n + 1)) / 6)) : 0; p.lift = 10 * up; p.air = up > 0.2;
      if (n < 12 && up <= 0.2) { p.root.sy = 0.92; p.root.sx = 1.05; }
      p.eyes = n < 14 ? 'shut' : 'open'; p.head.rot = -8 * (n < 14 ? 1 : 0); p.ears = [-10, -10]; p.wing.rot = p.air ? 40 : 0;
      if (p.air) eachLeg(b, p, (l, role) => { l.rot = front(role) ? -14 : 14; });
      const t = b.g.top; for (const o of [0, 0.45]) { const u = n / 20 + o; if (u < 1) p.fx.push({ kind: 'heart', x: t[0] + 6 + 14 * o + 3 * Math.sin(u * 8), y: t[1] + 2 - 24 * u }); }
    },
  },
  startle: {
    for: 'none', N: 16, key: 1, still: true,
    run(b, p, n, N) {
      const lift = [9, 14, 11, 4][n] || 0; p.lift = lift; p.air = lift > 0;
      if (p.air) { p.root.sy = 1.08; p.root.sx = 0.95; eachLeg(b, p, (l, role) => { l.rot = front(role) ? -22 : 22; l.dy = 2; }); p.wing.rot = 50; }
      else if (n < 6) { p.root.sy = 0.9; p.root.sx = 1.06; }
      const e = env(n, N, 1, 5); p.head.rot = -12 * e; p.ears = [-18 * e, -14 * e]; p.tail = -26 * e; p.tip = -10 * e;
      if (n < 8) p.fx.push({ kind: 'bang', x: b.g.top[0] + 12, y: b.g.top[1] - 2 - lift });
    },
  },
};

// A frog's jump: the jump itself, the back legs pushing off and trailing, the front legs reaching.
function hopPose(b, p, n, o) {
  const [ph, u] = jump(b, p, n, o);
  if (ph === 'duck') { p.head.dy += 2 * u; p.head.rot = -4 * u; }
  if (ph === 'air') { eachLeg(b, p, (l, role) => { if (back(role)) { l.rot = 62 * (1 - u) + 6; l.dy = 2; l.dx = -3 * (1 - u); } else { l.rot = -12 - 30 * u; l.dy = 1; } }); p.head.rot = -8 * (1 - 2 * u); }
  if (ph === 'land') { p.head.dy += 3 * (1 - u); p.head.rot = 6 * (1 - u); if (u > 0.5) p.eyes = 'half'; }
}

// A butterfly's wings folded up over its back by u (0 open as drawn, 1 shut): narrower, and
// turned upright, the far wing a little further so it shows behind the near one.
function fold(p, u) { p.wing.sx = 1 - 0.6 * u; p.wing.rot += 12 * u; p.wing.far = 10 * u; }

/**
 * The names of what an animal that moves this way ('walk', 'hop', 'perch') can do of its own
 * accord; with a live puppet's geom, only what fits its body (a frog croaks, a rabbit thumps, a heron preens).
 */
export const actsFor = (moves, geom = null) => Object.keys(ACTS).filter((a) => (ACTS[a].for === 'all' || ACTS[a].for === moves) && (!geom || !ACTS[a].needs || ACTS[a].needs(geom)));

/**
 * An animal's mind. update(dt, inputs) moves time on by dt seconds and returns
 * { pose, x, lift, facing, moved, act, ticks }: the pose to draw (drawLive, fxPixels), where the
 * animal is along the ground from where it began and how high off it (frame pixels), which way
 * it faces (1 the way the page draws it, -1 the other), how far it went in this update, the name
 * of what it is doing and how many new poses went by (0: nothing new to draw).
 * inputs: { travels: may it move along the ground; room: [left, right] how far it may be from
 * where it began (or one number for both ways); poke: it was just tapped; asleep: it is night;
 * want: the name of an act to do next; now: with want, begin it at once (on the ground, awake) }.
 */
export class LiveBrain {
  constructor(L, seed = 1) {
    this.L = L; this.g = L.geom; this.kind = L.moves; this.r = rand(seed * 7919 + 13);
    this.n = 0; this.acc = 0; this.x = 0; this.facing = 1; this.go = 0; this.act = null; this.cool = {}; this.out = null; this.poked = false; this.wanted = null;
    this.blinkAt = 10 + Math.floor(this.r() * 20); this.blinks = []; this.look = { rot: 0, dx: 0 }; this.lookTo = { rot: 0, dx: 0 }; this.lookAt = 8;
    this.twitchAt = 20 + Math.floor(this.r() * 30); this.twitch = null; this.joy = 0; this.turned = 0; this.airborne = false; this.folded = 0;
    this.foldAt = this.g?.flutter ? 6 + Math.floor(this.r() * 12) : Infinity; this.folding = null;
  }

  update(dt, inputs = {}) {
    this.acc += Math.max(0, dt || 0); let moved = 0; let ticks = 0;
    if (inputs.poke) this.poked = true;
    if (inputs.want) { this.wanted = inputs.want; this.rush = Boolean(inputs.now); }
    while (this.acc >= 1 / RATE - 1e-9 || !this.out) { if (this.out) this.acc -= 1 / RATE; moved += this.tick(inputs); ticks += 1; }
    return { ...this.out, moved, ticks };
  }

  begin(name) { const a = ACTS[name]; const N = typeof a.N === 'function' ? a.N(this.r) : Array.isArray(a.N) ? a.N[0] + Math.floor(this.r() * (a.N[1] - a.N[0] + 1)) : a.N; this.act = { name, def: a, n: 0, N, v: {} }; if (a.cool) this.cool[name] = this.n + N + a.cool; }

  // how far it may still go the way it faces (dir 1) or the other way (-1), in frame pixels
  ahead(inputs, dir = 1) {
    if (inputs.travels === false) return 0;
    const rm = inputs.room; if (rm === undefined || rm === null) return Infinity;
    const [lo, hi] = Array.isArray(rm) ? rm : [-rm, rm];
    return this.facing * dir > 0 ? hi - this.x : this.x - lo;
  }

  // what to do next: the act asked for, or one drawn by weight from those not cooling off that fit the room
  pick(inputs) {
    const k = this.L.k; const fits = (a) => { if (!a.far) return true; if (this.ahead(inputs) >= a.far * k) return true; if (this.ahead(inputs, -1) >= a.far * k) return 'turn'; return !a.moves && inputs.travels === false; };
    let name = null;
    if (this.wanted && ACTS[this.wanted]) { name = this.wanted; this.wanted = null; }
    else {
      const list = actsFor(this.kind, this.g).filter((a) => !(this.cool[a] > this.n) && fits(ACTS[a]) && a !== this.last);
      let sum = 0; for (const a of list) sum += ACTS[a].w;
      let at = this.r() * sum; name = 'idle';
      for (const a of list) { at -= ACTS[a].w; if (at <= 0) { name = a; break; } }
    }
    if (fits(ACTS[name]) === 'turn') { this.facing = -this.facing; this.turned = 2; }
    this.last = name; this.begin(name);
  }

  // one twelfth of a second: the next pose
  tick(inputs) {
    const r = this.r; const p = blank(); this.n += 1; const n = this.n; this.go = 0;
    const grounded = !this.airborne; const now = this.act?.name;
    if (!this.kind) { this.out = { pose: p, x: 0, lift: 0, facing: 1, act: 'still' }; return 0; }
    if (this.poked && grounded && now !== 'happy' && now !== 'startle') { this.poked = false; this.begin(now === 'sleep' || r() < 0.4 ? 'startle' : 'happy'); this.joy = 60; }
    else if (inputs.asleep && grounded && now !== 'sleep' && now !== 'startle' && now !== 'happy') this.begin('sleep');
    else if (!inputs.asleep && now === 'sleep') this.begin('wake');
    else if (this.rush && this.wanted && grounded && now !== 'sleep' && now !== 'wake') { this.rush = false; this.pick(inputs); }
    if (!this.act || this.act.n >= this.act.N) { if (inputs.asleep) this.begin('sleep'); else this.pick(inputs); }
    const act = this.act; const def = act.def;
    this.folded = 0;
    if (!def.quiet) this.ambient(p, n, def.still);
    def.run(this, p, act.n, act.N, act.v); act.n += 1;
    // a butterfly never swings its wings round like a bird: a wing lift folds them up instead
    if (this.g.flutter) { const u = Math.max(this.folded, Math.min(1, Math.abs(p.wing.rot) / 50)); p.wing.rot = 0; p.wing.dy = 0; fold(p, u); }
    if (this.turned > 0) { p.root.sx = 0.86; this.turned -= 1; }
    if (this.joy > 0) this.joy -= 1;
    // along the ground, as far as there is room
    const k = this.L.k; let moved = 0;
    if (this.go) { const want = this.go * k; const can = inputs.travels === false ? 0 : Math.max(0, Math.min(want, this.ahead(inputs))); moved = can * this.facing; this.x += moved; }
    this.airborne = p.air; p.flip = this.facing < 0;
    const a = Math.abs(p.lift); const lift = a < 0.5 ? 0 : Math.max(1, Math.round(a * k));
    this.out = { pose: p, x: Math.round(this.x), lift, facing: this.facing, act: act.name };
    return moved;
  }

  // what is always going on while it is awake: breath, blinks, a wandering head, ears and tail
  ambient(p, n, still) {
    const r = this.r; const ph = n % 30;
    if (ph >= 4 && ph < 16) p.body.dy -= 1;
    if (ph === 4 || ph === 5) p.head.dy += 1;
    if (ph === 16 || ph === 17) p.head.dy -= 1;
    if (n >= this.blinkAt) { this.blinks = r() < 0.25 ? [1, 1, 0, 0, 1, 1] : [1, 1]; this.blinkAt = n + 22 + Math.floor(r() * 36); }
    if (this.blinks.length && this.blinks.shift()) p.eyes = 'shut';
    if (n >= this.lookAt) {
      const big = this.kind === 'perch' ? [0, -14, 14, -24, 24, 0] : this.kind === 'hop' ? [0, 0, -6, 5, -10] : [0, 0, -8, 6, -14, 10];
      const rot = big[Math.floor(r() * big.length)]; this.lookTo = { rot, dx: this.kind === 'perch' ? -rot / 7 : Math.round(r() * 2 - 1) }; this.lookAt = n + 16 + Math.floor(r() * 34);
    }
    this.look.rot += (this.lookTo.rot - this.look.rot) * 0.6; this.look.dx += (this.lookTo.dx - this.look.dx) * 0.6;
    if (!still) { p.head.rot += this.look.rot; p.head.dx += this.look.dx; }
    if (n >= this.twitchAt) { this.twitch = { ear: r() < 0.5 ? 0 : 1, seq: r() < 0.4 ? [1, 1, 0, 1, 1] : [1, 1], dir: r() < 0.7 ? -1 : 1 }; this.twitchAt = n + 24 + Math.floor(r() * 50); }
    if (this.twitch) { if (this.twitch.seq.shift()) p.ears[this.twitch.ear] += 18 * this.twitch.dir; if (!this.twitch.seq.length) this.twitch = null; }
    const happy = this.joy > 0; const per = happy ? 6 : 28; const amp = happy ? 18 : 7;
    p.tail += amp * wave(n, per); p.tip += (amp + 3) * wave(n - (happy ? 1 : 4), per);
    // a butterfly at rest: every second or three its wings fold up, wait and open again
    if (this.g.flutter) {
      if (!this.folding && n >= this.foldAt) this.folding = { n: 0, hold: 2 + Math.floor(r() * 7) };
      const f = this.folding;
      if (f) { const N = 10 + f.hold; this.folded = Math.min(1, sm((f.n + 1) / 5), sm((N - f.n) / 5)); f.n += 1; if (f.n >= N) { this.folding = null; this.foldAt = n + 12 + Math.floor(r() * 24); } }
    }
  }
}

/**
 * The pose that shows an act best, for a picture of it (a "copy me" button): the act's pose at its
 * key tick (ACTS key: the top of a leap, the deepest dip of a sniff, a preen's wing up, a shake's
 * head thrown back), by a brain seeded `seed` standing still.
 */
export function actPose(L, act, seed = 7) {
  const b = new LiveBrain(L, seed); const key = ACTS[act]?.key ?? 4; let out = b.update(0, { travels: false, want: act, now: true });
  for (let i = 0; i < 80 && !(out.act === act && b.act.n > key); i += 1) out = b.update(1 / RATE, { travels: false });
  return out.pose;
}

/** A live puppet and its brain together: { live, brain }. */
export function bringToLife(look, t, long = SPRITE, seed = 1) { const live = makeLive(look, t, long); return { live, brain: new LiveBrain(live, seed) }; }
