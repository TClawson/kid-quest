// The rope engine of the Craft House's how-to guides: knots taught by pictures drawn in code. A
// wrong picture teaches a wrong knot, so the engine checks every knot before it draws it.
//
// A knot (js/knots.js holds the ones there are) is written like this:
//   { id, name, box: [w, h],            the picture's size; x right, y down
//     crossings: 3, det: 3,             what the checks must find (det: one-rope knots only;
//     link: 0, seq: '1U 2O ...',        link: how two ropes wind around each other, see linkSum;
//     inside: true,                     seq: the whole crossing sequence, see crossingSequence;
//                                       inside: the working end finishes shut inside a loop)
//     ropes: [{ pts: [[x, y], ...],     the centreline: a smooth curve through these points, from
//               snug: [[x, y], ...],    the standing end to the working end; snug: the same knot
//               marks: 'OUOUOU',        pulled tight. marks: O (over) or U (under) for each
//               color, look, ink }],    crossing, in the order this rope meets them. look: 'dots'
//                                       is a braided cord (dots, not twist marks, in the color ink)
//     objects: [{ kind: 'post', at, r }, { kind: 'ring', at, r, front: [deg, deg] }],
//     steps: [{ to: 7.5, title, words }, ..., { title, words }, { snug: true, title, words }] }
// A step's `to` is where the working end has got to, counted in control points (7.5 = halfway
// from point 7 to point 8); with two ropes it is a list, one number per rope (0: not laid yet).
// No `to` means the whole rope; snug: true is the tight picture. A step's picture shows the rope
// laid so far, the part laid in this step drawing itself in the viewer, and a bold arrow for the
// next move (it dives under the rope where the next move goes under, and under itself where the
// move crosses itself); before the snug picture the arrows say "pull".
//
// layKnot finds the crossings (the sampled curves intersected with themselves and each other),
// orders them along each rope and matches them with the marks. checkKnot lists what is wrong:
// grazes, crossings too close to draw, marks that disagree, a snug picture that is another knot,
// a step that ends on a crossing, a wrong crossing count, knot determinant, sequence or link sum. ropeSteps refuses
// to draw a knot that fails. Checks only a person can do: tie it from the printed page.

import { MAX_WORDS, wordCount } from './guidekit.js';

const PAPER = '#fffdf6';
const INK = '#2a1838';
const BODY = ['#f2c56b', '#93d3a2']; // the first rope, a second rope
const TWIST = '#b47a22';
const TIP = '#e03131'; // the whipped working end
const ARROW = '#1864c7';

/** The rope's measures, in picture units. */
export const ROPE = { w: 11, edge: 1.8, gap: 3.5, per: 24, minAngle: 30 };
const W_OUT = ROPE.w + 2 * ROPE.edge; // the rope with its dark edges
const HC = W_OUT / 2 + ROPE.gap; // half the paper casing under an over strand
const CLEAR = W_OUT + 1.5; // away from a crossing, two centrelines are never nearer than this
const PITCH = 6; // between twist marks
const TIP_LEN = 8;
const PER = ROPE.per;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const f1 = (n) => String(Math.round(n * 10) / 10);

// ---------- the centreline ----------

/** A point of the centripetal Catmull-Rom curve from p1 to p2 (it never loops between points). */
function curvePoint(p0, p1, p2, p3, u) {
  const d = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-6;
  const t1 = d(p0, p1);
  const t2 = t1 + d(p1, p2);
  const t3 = t2 + d(p2, p3);
  const t = t1 + u * (t2 - t1);
  const mix = (a, b, ta, tb) => [((tb - t) * a[0] + (t - ta) * b[0]) / (tb - ta), ((tb - t) * a[1] + (t - ta) * b[1]) / (tb - ta)];
  const a1 = mix(p0, p1, 0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2);
}

/** The curve through pts as a fine polyline: [{ x, y, s }], s the length along the rope so far. */
function sample(pts) {
  const n = pts.length;
  const past = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]]; // the ends run straight on
  const all = [past(pts[0], pts[1]), ...pts, past(pts[n - 1], pts[n - 2])];
  const out = [];
  for (let i = 0; i < n - 1; i += 1) for (let k = 0; k < PER; k += 1) out.push(curvePoint(all[i], all[i + 1], all[i + 2], all[i + 3], k / PER));
  out.push(pts[n - 1]);
  let s = 0;
  return out.map((p, i) => {
    if (i) s += Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]);
    return { x: p[0], y: p[1], s };
  });
}

/** The point and the direction of a rope at length s along it. */
function at(r, s0) {
  const p = r.p;
  const s = Math.max(0, Math.min(r.len, s0));
  let lo = 0;
  let hi = p.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].s <= s) lo = m; else hi = m; }
  const a = p[lo];
  const b = p[hi];
  const L = b.s - a.s || 1;
  const u = (s - a.s) / L;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, dx: (b.x - a.x) / L, dy: (b.y - a.y) / L, i: lo };
}

/** The centreline from length s0 to s1, as points. */
function stretch(r, s0, s1) {
  const a = at(r, s0);
  const b = at(r, s1);
  const out = [[a.x, a.y]];
  for (let i = a.i + 1; i <= b.i; i += 1) if (r.p[i].s > s0 + 1e-6 && r.p[i].s < s1 - 1e-6) out.push([r.p[i].x, r.p[i].y]);
  out.push([b.x, b.y]);
  return out;
}

/** The length along a rope at control point number t (it may be a fraction). */
function lengthAt(r, t) {
  const f = Math.max(0, Math.min(r.p.length - 1, t * PER));
  const i = Math.min(r.p.length - 2, Math.floor(f));
  return r.p[i].s + (r.p[i + 1].s - r.p[i].s) * (f - i);
}

// ---------- crossings ----------

/**
 * A knot laid out: its ropes sampled, every crossing found and numbered in the order the ropes
 * first meet them, the visits along each rope matched with the marks, and what is wrong.
 * { ropes: [{ p, len, marks, color }], crossings: [{ n, x, y, sin, over, v: [{ rope, s }, { rope, s }] }],
 *   visits: [[{ c, k, s, mark }]] per rope, errors: [text] }
 * crossing.over: which of its two visits (v[0] the earlier one) goes over.
 */
export function layKnot(knot, { snug = false } = {}) {
  const errors = [];
  const ropes = (knot.ropes || []).map((r, i) => {
    const pts = (snug && r.snug) || r.pts || [];
    if (pts.length < 2) { errors.push(`rope ${i + 1} needs at least two points`); return { p: [{ x: 0, y: 0, s: 0 }, { x: 1, y: 0, s: 1 }], len: 1, marks: '', color: BODY[i % 2] }; }
    const p = sample(pts);
    return { p, len: p[p.length - 1].s, marks: String(r.marks || '').replace(/[\s,]/g, '').toUpperCase(), color: r.color || BODY[i % 2], look: r.look || 'twist', ink: r.ink || TWIST };
  });

  // every place two pieces of the sampled curves cross
  const crossings = [];
  for (let a = 0; a < ropes.length; a += 1) for (let b = a; b < ropes.length; b += 1) {
    const A = ropes[a].p;
    const B = ropes[b].p;
    for (let i = 0; i < A.length - 1; i += 1) for (let j = a === b ? i + 2 : 0; j < B.length - 1; j += 1) {
      const ux = A[i + 1].x - A[i].x;
      const uy = A[i + 1].y - A[i].y;
      const vx = B[j + 1].x - B[j].x;
      const vy = B[j + 1].y - B[j].y;
      const den = ux * vy - uy * vx;
      if (Math.abs(den) < 1e-12) continue;
      const wx = B[j].x - A[i].x;
      const wy = B[j].y - A[i].y;
      const p = (wx * vy - wy * vx) / den;
      const q = (wx * uy - wy * ux) / den;
      if (p < 0 || p >= 1 || q < 0 || q >= 1) continue;
      const lu = Math.hypot(ux, uy);
      const lv = Math.hypot(vx, vy);
      crossings.push({
        x: A[i].x + ux * p, y: A[i].y + uy * p, sin: Math.abs(den) / (lu * lv), turn: Math.sign(den), over: null,
        v: [{ rope: a, s: A[i].s + p * lu }, { rope: b, s: B[j].s + q * lv }],
      });
    }
  }
  // in order along each rope, numbered as they are first met
  const visits = ropes.map(() => []);
  for (const c of crossings) c.v.forEach((v, k) => visits[v.rope].push({ c, k, s: v.s }));
  visits.forEach((list) => list.sort((p, q) => p.s - q.s));
  let n = 0;
  for (const list of visits) for (const v of list) if (!v.c.n) { n += 1; v.c.n = n; }
  crossings.sort((p, q) => p.n - q.n);
  for (const c of crossings) {
    // how far the over strand is drawn again: lc the casing, lp the strand on top of it
    c.lc = (W_OUT / 2 + HC * Math.sqrt(Math.max(0, 1 - c.sin * c.sin))) / Math.max(c.sin, 0.3) + 0.5;
    c.lp = c.lc + 3;
  }

  // the marks: one per visit, and each crossing once over and once under
  ropes.forEach((r, i) => {
    if (/[^OU]/.test(r.marks)) errors.push(`rope ${i + 1}: marks are O (over) and U (under) only, not "${r.marks}"`);
    if (r.marks.length !== visits[i].length) errors.push(`rope ${i + 1} meets ${visits[i].length} crossings but has ${r.marks.length} marks ("${r.marks}")`);
    visits[i].forEach((v, k) => { v.mark = 'OU'.includes(r.marks[k] || '?') ? r.marks[k] : null; v.at = k; v.rope = i; });
  });
  for (const c of crossings) {
    const [p, q] = [0, 1].map((k) => visits[c.v[k].rope].find((v) => v.c === c && v.k === k));
    const where = (v) => `mark ${v.at + 1}${ropes.length > 1 ? ` of rope ${v.rope + 1}` : ''}`;
    if (p.mark && q.mark && p.mark === q.mark) errors.push(`crossing ${c.n} is marked ${p.mark === 'O' ? 'over' : 'under'} both times the rope meets it (${where(p)} and ${where(q)}): one must be O, the other U`);
    else if (p.mark && q.mark) c.over = p.mark === 'O' ? 0 : 1;
  }

  // grazes: strands that cross at a flat angle
  const near = (c) => `(${Math.round(c.x)}, ${Math.round(c.y)})`;
  for (const c of crossings) {
    const deg = Math.asin(Math.min(1, c.sin)) * 180 / Math.PI;
    if (deg < ROPE.minAngle) errors.push(`crossing ${c.n} near ${near(c)} is a graze: the strands meet at ${Math.round(deg)} degrees, and need ${ROPE.minAngle}`);
  }
  // crossings too close to draw: anywhere, and one after the other along a rope
  const told = new Set();
  for (let i = 0; i < crossings.length; i += 1) for (let j = i + 1; j < crossings.length; j += 1) {
    const [p, q] = [crossings[i], crossings[j]];
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    const need = Math.max(p.lp, q.lp) + HC;
    if (d < need) { told.add(`${p.n},${q.n}`); errors.push(`crossings ${p.n} and ${q.n} are ${f1(d)} apart near ${near(p)}: too close to draw (they need ${f1(need)})`); }
  }
  visits.forEach((list, i) => {
    for (let k = 0; k + 1 < list.length; k += 1) {
      const [p, q] = [list[k], list[k + 1]];
      const need = p.c.lp + q.c.lp;
      const key = [p.c.n, q.c.n].sort((x, y) => x - y).join(',');
      if (q.s - p.s < need && !told.has(key)) { told.add(key); errors.push(`crossings ${p.c.n} and ${q.c.n} are ${f1(q.s - p.s)} apart along rope ${i + 1}: too close to draw (they need ${f1(need)})`); }
    }
    // an end that stops on a crossing
    const r = ropes[i];
    if (list.length && list[0].s < list[0].c.lp + W_OUT) errors.push(`rope ${i + 1} starts on crossing ${list[0].c.n}: make the end longer`);
    if (list.length && r.len - list[list.length - 1].s < list[list.length - 1].c.lp + W_OUT + TIP_LEN) errors.push(`rope ${i + 1} ends on crossing ${list[list.length - 1].c.n}: make the end longer`);
  });
  // near misses: strands that run closer than a rope's width without crossing there
  for (let a = 0; a < ropes.length; a += 1) for (let b = a; b < ropes.length; b += 1) {
    const A = ropes[a].p;
    const B = ropes[b].p;
    let worst = null;
    for (let i = 0; i < A.length; i += 2) for (let j = a === b ? i + 2 : 0; j < B.length; j += 2) {
      if (a === b && B[j].s - A[i].s < 2.5 * CLEAR) continue;
      const d = Math.hypot(A[i].x - B[j].x, A[i].y - B[j].y);
      if (d >= CLEAR || (worst && d >= worst.d)) continue;
      const explained = crossings.some((c) => {
        const R = c.lp + CLEAR;
        const fits = (k, l) => c.v[k].rope === a && c.v[l].rope === b && Math.abs(A[i].s - c.v[k].s) < R && Math.abs(B[j].s - c.v[l].s) < R;
        return fits(0, 1) || fits(1, 0);
      });
      if (!explained) worst = { d, x: (A[i].x + B[j].x) / 2, y: (A[i].y + B[j].y) / 2 };
    }
    if (worst) errors.push(`rope ${a + 1} runs ${f1(worst.d)} from ${a === b ? 'itself' : `rope ${b + 1}`} near ${near(worst)} without crossing there (a graze): strands need ${f1(CLEAR)} between their middles`);
  }
  return { ropes, crossings, visits, errors };
}

/** The crossing numbers in the order each rope meets them: [[1, 2, 3, 1, 2, 3]] for the overhand. */
export const crossingOrder = (lay) => lay.visits.map((list) => list.map((v) => v.c.n));

/**
 * A laid knot's crossing sequence as text: each rope's crossings with their marks, then each
 * crossing's handedness (+ or -). Two pictures with the same text show the same knot the same
 * way round; a mirror picture differs in the hands.
 */
export function crossingSequence(lay) {
  const hand = (c) => (c.over == null ? '?' : (c.over === 0 ? c.turn : -c.turn) > 0 ? '+' : '-');
  return `${lay.visits.map((list) => list.map((v) => `${v.c.n}${v.mark || '?'}`).join(' ')).join(' | ')} ${lay.crossings.map(hand).join('')}`.trim();
}

/**
 * How two ropes wind around each other: every rope runs from its standing end to its working
 * end, each crossing between two different ropes counts +1 or -1 by its handedness, and the sum
 * is the answer. Half a knot tied with two ends (an end over the other, under, and up) is three
 * such crossings of one hand: +3 or -3. A square knot is one half knot of each hand: 0. A granny
 * is the same half knot twice: +6 or -6. (With each rope's own ends joined far away this is twice
 * the linking number, so no way of laying the same knot changes it.) What it cannot tell: a
 * thief knot (a square knot with one rope's ends swapped) is 0 too, and so are two ropes that
 * only lie on each other; the crossing count and the sequence (`seq`) are there for those.
 */
export function linkSum(lay) {
  let sum = 0;
  for (const c of lay.crossings) {
    if (c.v[0].rope === c.v[1].rope) continue;
    if (c.over == null) throw new Error(`crossing ${c.n} has no over and under`);
    sum += c.over === 0 ? c.turn : -c.turn;
  }
  return sum;
}

// ---------- the knot determinant ----------

/** The determinant of a square matrix of BigInts, exactly (Bareiss: every division is whole). */
function bigDet(A) {
  const n = A.length;
  if (!n) return 1n;
  let sign = 1n;
  let prev = 1n;
  for (let k = 0; k < n - 1; k += 1) {
    if (A[k][k] === 0n) {
      const r = A.findIndex((row, i) => i > k && row[k] !== 0n);
      if (r < 0) return 0n;
      [A[k], A[r]] = [A[r], A[k]];
      sign = -sign;
    }
    for (let i = k + 1; i < n; i += 1) for (let j = k + 1; j < n; j += 1) A[i][j] = (A[i][j] * A[k][k] - A[i][k] * A[k][j]) / prev;
    prev = A[k][k];
  }
  return sign * A[n - 1][n - 1];
}

/**
 * The knot determinant of a closed rope from its crossings: order: the crossing met at each
 * visit, marks: 'O' or 'U' for each visit. The rope is cut into arcs at every under pass (the
 * last arc joins the first: the ends are joined far away); each crossing gives the row
 * 2 x (over arc) - (arc going in under) - (arc coming out); the determinant of that matrix
 * without one row and one column is the knot's: 1 unknot, 3 overhand, 5 figure-eight.
 */
export function knotDeterminant(order, marks) {
  const ids = [...new Set(order)];
  const n = ids.length;
  if (order.length !== 2 * n || marks.length !== order.length) throw new Error('every crossing must be met twice, with a mark each time');
  const M = Array.from({ length: n }, () => Array(n).fill(0n));
  let arc = 0;
  order.forEach((id, k) => {
    const row = M[ids.indexOf(id)];
    if (marks[k] === 'O') row[arc % n] += 2n;
    else { row[arc % n] -= 1n; arc += 1; row[arc % n] -= 1n; }
  });
  if (arc !== n) throw new Error('every crossing must be met once over and once under');
  const d = bigDet(M.slice(0, n - 1).map((row) => row.slice(0, n - 1)));
  return Number(d < 0n ? -d : d);
}

/** Whether a rope's end can be led straight off to far away without meeting any rope. */
function endIsOutside(lay, r, last) {
  const P = lay.ropes[r].p;
  const e = last ? P[P.length - 1] : P[0];
  for (let k = 0; k < 36; k += 1) {
    const fx = e.x + Math.cos(k * Math.PI / 18) * 1e5;
    const fy = e.y + Math.sin(k * Math.PI / 18) * 1e5;
    const hit = lay.ropes.some((rope, ri) => rope.p.some((a, j) => {
      const b = rope.p[j + 1];
      if (!b || (ri === r && j === (last ? P.length - 2 : 0))) return false;
      const side = (px, py, qx, qy, x, y) => (qx - px) * (y - py) - (qy - py) * (x - px);
      return side(e.x, e.y, fx, fy, a.x, a.y) * side(e.x, e.y, fx, fy, b.x, b.y) <= 0 && side(a.x, a.y, b.x, b.y, e.x, e.y) * side(a.x, a.y, b.x, b.y, fx, fy) <= 0;
    }));
    if (!hit) return true;
  }
  return false;
}

/**
 * The determinant of a knot tied in one rope, its ends joined far away. flip: a crossing's
 * number, to see the knot with that one crossing the other way. Throws when it cannot be told:
 * two ropes, something wrong with the crossings, or an end shut inside the knot.
 */
export function determinantOf(knot, { snug = false, flip = 0 } = {}) {
  const lay = layKnot(knot, { snug });
  if (lay.ropes.length !== 1) throw new Error('the determinant is for a knot tied in one rope');
  if (lay.errors.length) throw new Error(lay.errors[0]);
  for (const last of [false, true]) if (!endIsOutside(lay, 0, last)) throw new Error(`the ${last ? 'working' : 'standing'} end is shut inside the knot: its ends cannot be joined far away`);
  const order = crossingOrder(lay)[0];
  const marks = lay.visits[0].map((v, k) => (order[k] === flip ? (v.mark === 'O' ? 'U' : 'O') : v.mark));
  return knotDeterminant(order, marks);
}

// ---------- the steps and the checks ----------

/** Where each rope has got to at each step, as lengths: [[s per rope] per step]. */
function stepEnds(knot, lay) {
  let now = lay.ropes.map(() => 0);
  return knot.steps.map((st) => {
    if (st.to == null || st.snug) now = lay.ropes.map((r) => r.len);
    else now = lay.ropes.map((r, i) => { const t = Array.isArray(st.to) ? st.to[i] : i === 0 ? st.to : null; return t == null ? now[i] : lengthAt(r, t); });
    return now;
  });
}

/** Everything wrong with a knot (an empty list when it is fine to draw and to teach). */
export function checkKnot(knot) {
  const bad = [];
  if (!knot?.id || !Array.isArray(knot.box) || !knot.ropes?.length || !knot.steps?.length) return ['a knot needs an id, a box, ropes and steps'];
  const loose = layKnot(knot);
  bad.push(...loose.errors);
  if (knot.crossings != null && loose.crossings.length !== knot.crossings) bad.push(`${loose.crossings.length} crossings found, ${knot.crossings} expected`);
  const hasSnug = knot.ropes.some((r) => r.snug);
  if (hasSnug) {
    const snug = layKnot(knot, { snug: true });
    bad.push(...snug.errors.map((e) => `snug: ${e}`));
    if (crossingSequence(snug) !== crossingSequence(loose)) bad.push(`snug: the tight picture is not the loose knot: its crossings run ${crossingSequence(snug)}, the loose ones ${crossingSequence(loose)}`);
  }
  if (knot.steps.some((s) => s.snug) && !hasSnug) bad.push('a snug step needs snug points');
  // the sequence written down by hand from the real knot, and how two ropes wind around each other
  if (knot.seq != null && crossingSequence(loose) !== knot.seq) bad.push(`the crossings run ${crossingSequence(loose)}, not ${knot.seq}: this is another knot`);
  // a loop knot whose end must finish inside its loop (a bowline's does: outside is another knot)
  if (knot.inside != null && !loose.errors.length) {
    for (const snug of hasSnug ? [false, true] : [false]) {
      const lay = layKnot(knot, { snug });
      const out = endIsOutside(lay, lay.ropes.length - 1, true);
      if (out === Boolean(knot.inside)) bad.push(`${snug ? 'snug: ' : ''}the working end finishes ${out ? 'outside' : 'inside'} the loop, and must finish ${out ? 'inside' : 'outside'} it`);
    }
  }
  if (knot.link != null && !bad.length) {
    for (const snug of hasSnug ? [false, true] : [false]) {
      const n = linkSum(layKnot(knot, { snug }));
      if (n !== knot.link) bad.push(`${snug ? 'snug: ' : ''}the ropes wind around each other ${n > 0 ? '+' : ''}${n}, not ${knot.link}: one half is tied the wrong way round${Math.abs(n) === 6 && knot.link === 0 ? ' (a granny knot)' : ''}`);
    }
  }
  if (knot.det != null && !bad.length) {
    for (const snug of hasSnug ? [false, true] : [false]) {
      try {
        const d = determinantOf(knot, { snug });
        if (d !== knot.det) bad.push(`${snug ? 'snug: ' : ''}the knot determinant is ${d}, not ${knot.det}: a crossing is the wrong way up`);
      } catch (e) { bad.push(e.message); }
    }
  }
  // the steps: forward only, never ending on a crossing, few words
  const ends = stepEnds(knot, loose);
  knot.steps.forEach((st, k) => {
    if (!st.title || !st.words || wordCount(st.words) > MAX_WORDS) bad.push(`step ${k + 1}: a title and at most ${MAX_WORDS} words (${wordCount(st.words)})`);
    if (st.snug) return;
    ends[k].forEach((e, i) => {
      if (k && e < ends[k - 1][i] - 1e-6) bad.push(`step ${k + 1}: rope ${i + 1} goes backwards`);
      if (e <= 0 || e >= loose.ropes[i].len - 1e-6) return;
      // (a crossing counts once its other strand is laid too)
      for (const v of loose.visits[i]) if (Math.abs(v.s - e) < v.c.lp + W_OUT / 2 + 2 && v.c.v[1 - v.k].s <= ends[k][v.c.v[1 - v.k].rope]) bad.push(`step ${k + 1} ends on crossing ${v.c.n}: move its end ${f1(v.c.lp + W_OUT / 2 + 2)} away along the rope`);
    });
  });
  return bad;
}

// ---------- drawing ----------

/** Points as a path. Points nearly on top of each other are dropped: a tiny last piece would turn a square end askew. */
function pathOf(pts) {
  const keep = [];
  for (const p of pts) if (!keep.length || Math.hypot(p[0] - keep[keep.length - 1][0], p[1] - keep[keep.length - 1][1]) >= 0.4) keep.push(p);
  const last = pts[pts.length - 1];
  if (keep.length > 1 && keep[keep.length - 1] !== last) keep[keep.length - 1] = last;
  return keep.map((p, i) => `${i ? 'L' : 'M'}${f1(p[0])} ${f1(p[1])}`).join('');
}

/** The slanted twist marks of a rope between two lengths (always at the same places along it). */
function twist(r, s0, s1) {
  let d = '';
  if (r.look === 'dots') {
    // a braided cord: a row of pale dots down its middle (it reads apart from the twisted rope in gray too)
    for (let k = Math.ceil(s0 / PITCH); k * PITCH <= s1; k += 1) { const a = at(r, k * PITCH); d += `M${f1(a.x)} ${f1(a.y)}h0`; }
    return d ? `<path d="${d}" fill="none" stroke="${r.ink}" stroke-width="3.4" stroke-linecap="round"/>` : '';
  }
  const h = ROPE.w / 2 - 0.9;
  for (let k = Math.ceil(s0 / PITCH); k * PITCH <= s1; k += 1) {
    const a = at(r, k * PITCH - 2.4);
    const b = at(r, k * PITCH + 2.4);
    d += `M${f1(a.x - a.dy * h)} ${f1(a.y + a.dx * h)}L${f1(b.x + b.dy * h)} ${f1(b.y - b.dx * h)}`;
  }
  return d ? `<path d="${d}" fill="none" stroke="${r.ink}" stroke-width="1.15" stroke-linecap="round"/>` : '';
}

/**
 * A piece of rope in its three layers: { edge, body, marks } (marks up to length sMarks). Laid in
 * that order, pieces that meet end to end show no seam. patch: a piece laid on top of the same
 * rope (the over strand at a crossing): its body and marks reach a little past its edge, so its
 * square ends cannot be seen.
 */
function ropePiece(r, s0, s1, cap, sMarks = s1, patch = false) {
  const line = `fill="none" stroke-linecap="${cap}" stroke-linejoin="round"`;
  return {
    edge: `<path d="${pathOf(stretch(r, s0, s1))}" stroke="${INK}" stroke-width="${f1(W_OUT)}" ${line}/>`,
    body: `<path d="${pathOf(patch ? stretch(r, s0 - 0.8, s1 + 0.8) : stretch(r, s0, s1))}" stroke="${r.color}" stroke-width="${ROPE.w}" ${line}/>`,
    marks: patch ? twist(r, s0 - 2.6, Math.min(s1 + 2.6, sMarks)) : twist(r, s0, Math.min(s1, sMarks)),
  };
}

/** The whipped tip of the working end: red, with a dark turn of twine behind it. */
function tipPiece(r, e) {
  const d = pathOf(stretch(r, e - TIP_LEN, e));
  const a = at(r, e - TIP_LEN);
  const h = ROPE.w / 2;
  return `<path d="${d}" stroke="${TIP}" stroke-width="${ROPE.w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<path d="${pathOf(stretch(r, e - TIP_LEN - h - 1, e - TIP_LEN))}" stroke="${r.color}" stroke-width="${ROPE.w}" fill="none"/>`
    + `<path d="M${f1(a.x - a.dy * h)} ${f1(a.y + a.dx * h)}L${f1(a.x + a.dy * h)} ${f1(a.y - a.dx * h)}" stroke="${INK}" stroke-width="1.6"/>`;
}

const AW = 4.6; // the arrow's line
const HEAD = 12;
function arrowHead(x, y, dx, dy) {
  const bx = x - dx * HEAD;
  const by = y - dy * HEAD;
  const w = 7;
  return `<path d="M${f1(x)} ${f1(y)}L${f1(bx - dy * w)} ${f1(by + dx * w)}L${f1(bx + dy * w)} ${f1(by - dx * w)}Z" fill="${ARROW}" stroke="${PAPER}" stroke-width="1.4" stroke-linejoin="round" paint-order="stroke"/>`;
}
const arrowLine = (pts, cased) => `${cased ? `<path d="${pathOf(pts)}" fill="none" stroke="${PAPER}" stroke-width="${AW + 3.2}" stroke-linejoin="round"/>` : ''}<path d="${pathOf(pts)}" fill="none" stroke="${ARROW}" stroke-width="${AW}" stroke-linejoin="round"/>`;

/**
 * The arrow for the next move of rope i, from where its end is (from) along its path to where
 * the next step ends (to): { under, over }. The whole arrow lies under the rope; on top of the
 * rope it is drawn again except where the move goes under a strand already laid, so it shows
 * over and under the way the rope will go.
 */
function moveArrow(lay, i, from, to, laid) {
  const r = lay.ropes[i];
  const s0 = from > 0 ? from + W_OUT / 2 + 3.5 : 0;
  const s1 = to - HEAD + 1;
  if (s1 - s0 < 6) return { under: '', over: '' };
  // it dives under a strand already laid, and under its own path where the move crosses itself
  // (there the arrow is cut in the layer under the rope too: nothing else would hide it)
  const other = (v) => v.c.v[1 - v.k];
  const own = (v) => other(v).rope === i && other(v).s > from && other(v).s < to;
  const dives = lay.visits[i].filter((v) => v.s > from && v.s < to && v.mark === 'U' && (other(v).s <= laid[other(v).rope] || own(v)))
    .map((v) => { const w = (own(v) ? AW / 2 + 3.4 : W_OUT / 2) / Math.max(v.c.sin, 0.3) + 1.2; return [v.s - w, v.s + w, own(v)]; });
  const pieces = (cuts, cased) => {
    let out = '';
    let s = s0;
    for (const [a, b] of [...cuts, [s1, s1]]) {
      if (a - s > 0.5) out += arrowLine(stretch(r, s, Math.min(a, s1)), cased);
      s = Math.max(s, b);
    }
    return out;
  };
  const tip = at(r, to);
  return { under: pieces(dives.filter((d) => d[2]), false), over: pieces(dives, true) + arrowHead(tip.x, tip.y, tip.dx, tip.dy) };
}

/** "Pull": a short arrow beside each end of each rope, pointing out along it. */
function pullArrows(lay, box) {
  let out = '';
  lay.ropes.forEach((r, ri) => {
    for (const last of [false, true]) {
      // the part of this end inside the picture
      const inside = (s) => { const p = at(r, s); return p.x > 9 && p.y > 9 && p.x < box[0] - 9 && p.y < box[1] - 9; };
      let e = last ? r.len - 2 : 2;
      while (!inside(e) && e > 0 && e < r.len) e += last ? -2 : 2;
      const past = (last ? e > r.len - 3 : e < 3) ? 9 : 0; // an end inside the picture: the arrow runs on past it
      const len = past ? 24 : 19; // shorter where the rope leaves the picture: the knot is near
      const inner = last ? e - len : e + len;
      const spot = (k) => {
        const s = inner + (e - inner) * k / 8;
        const p = at(r, s);
        const more = k > 8 ? (k - 8) / 2 * past * (last ? 1 : -1) : 0;
        return { x: p.x + p.dx * more, y: p.y + p.dy * more, dx: p.dx, dy: p.dy };
      };
      let best = null;
      for (const side of [1, -1]) {
        const off = side * (W_OUT / 2 + 7);
        const pts = [];
        for (let k = 0; k <= 10; k += 1) { const p = spot(k); pts.push([p.x - p.dy * off, p.y + p.dx * off]); }
        let room = Infinity;
        lay.ropes.forEach((o, oi) => o.p.forEach((q) => {
          if (oi === ri && Math.abs(q.s - (inner + e) / 2) < len / 2 + W_OUT) return;
          for (const p of pts) room = Math.min(room, Math.hypot(p[0] - q.x, p[1] - q.y));
        }));
        if (!best || room > best.room) best = { room, pts };
      }
      const [a, b] = [best.pts[9], best.pts[10]];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      out += arrowLine(best.pts.slice(0, 9), true) + arrowHead(b[0], b[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L);
    }
  });
  return out;
}

/** A post seen from above, or a ring (the part of the ring in `front` lies on top of the rope). */
function objectParts(o) {
  const [x, y] = o.at;
  const r = o.r || 12;
  if (o.kind === 'post') return { under: `<circle cx="${x}" cy="${y}" r="${r}" fill="#b98a5e" stroke="${INK}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${f1(r * 0.55)}" fill="none" stroke="#8a5530" stroke-width="1.4"/>`, over: '' };
  if (o.kind === 'ring') {
    const ring = (d) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="7"/><path d="${d}" fill="none" stroke="#ced4da" stroke-width="3.8"/>`;
    const pt = (deg) => `${f1(x + r * Math.cos(deg * Math.PI / 180))} ${f1(y + r * Math.sin(deg * Math.PI / 180))}`;
    const whole = `M${pt(0)}A${r} ${r} 0 1 1 ${pt(180)}A${r} ${r} 0 1 1 ${pt(0)}Z`;
    if (!o.front) return { under: ring(whole), over: '' };
    const [a, b] = o.front;
    const arc = `M${pt(a)}A${r} ${r} 0 ${((b - a) % 360 + 360) % 360 > 180 ? 1 : 0} 1 ${pt(b)}`;
    return { under: ring(whole), over: `<path d="${arc}" fill="none" stroke="${PAPER}" stroke-width="${f1(7 + 2 * ROPE.gap)}"/>${ring(arc)}` };
  }
  throw new Error(`unknown object: ${o.kind}`);
}

/**
 * One picture: the ropes of a laid knot up to `to` (a length per rope), the part after `from`
 * drawing itself in the viewer (behind a mask whose line is a gk-draw stroke), every crossing
 * with both strands laid drawn over and under, then the arrows: `next` (lengths) the next move,
 * or pull: true.
 */
function picture(knot, lay, { to, from = to, next = null, pull = false, id, label, extra = '' }) {
  const [W, H] = knot.box;
  const mask = `rk-${id}`;
  const masked = (html) => (html ? `<g mask="url(#${mask})">${html}</g>` : '');
  let lines = '';
  let tips = '';
  const old = { edge: '', body: '', marks: '' };
  const fresh = { edge: '', body: '', marks: '' };
  lay.ropes.forEach((r, i) => {
    const e = to[i];
    if (e <= 0) return;
    const f = Math.min(from[i], e);
    const sMarks = e - TIP_LEN - 1;
    const add = (into, piece) => { for (const k of ['edge', 'body', 'marks']) into[k] += piece[k]; };
    if (f > 0) add(old, ropePiece(r, 0, f, 'round', sMarks));
    if (e - f > 0.5) {
      const s0 = Math.max(0, f - 1);
      add(fresh, ropePiece(r, s0, e, 'round', sMarks));
      lines += `<path class="gk-draw" pathLength="1" style="--i:${i}" d="${pathOf(stretch(r, s0, e))}" fill="none" stroke="#fff" stroke-width="${f1(2 * HC + 6)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    const tip = tipPiece(r, e);
    tips += e - f > 0.5 ? masked(tip) : tip;
  });
  // all the edges, then all the bodies, then the marks: where the new part starts nothing shows
  const base = ['edge', 'body', 'marks'].map((k) => old[k] + masked(fresh[k])).join('');
  // every crossing whose two strands are both laid: the over strand again, on a paper casing
  let patches = '';
  for (const c of lay.crossings) {
    if (c.over == null || c.v.some((v) => v.s > to[v.rope])) continue;
    const o = c.v[c.over];
    const r = lay.ropes[o.rope];
    const top = ropePiece(r, o.s - c.lp, o.s + c.lp, 'butt', to[o.rope] - TIP_LEN - 1, true);
    const patch = `<path d="${pathOf(stretch(r, o.s - c.lc, o.s + c.lc))}" fill="none" stroke="${PAPER}" stroke-width="${f1(2 * HC)}"/>${top.edge}${top.body}${top.marks}`;
    patches += `<g data-crossing="${c.n}" data-over="${o.rope + 1}">${o.s > from[o.rope] ? masked(patch) : patch}</g>`;
  }
  // the arrows
  let under = '';
  let over = '';
  if (next) {
    lay.ropes.forEach((r, i) => {
      if (next[i] - to[i] < 1) return;
      const a = moveArrow(lay, i, to[i], next[i], to);
      under += a.under; over += a.over;
    });
  }
  if (pull) over += pullArrows(lay, knot.box);
  const late = (html) => (html ? `<g class="gk-new rk-arrow" style="--i:14">${html}</g>` : '');
  const objs = (knot.objects || []).map(objectParts);
  return `<svg class="gk-pic gk-rope" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}">`
    + `<rect width="${W}" height="${H}" fill="${PAPER}"/>`
    + (lines ? `<mask id="${mask}" maskUnits="userSpaceOnUse" x="-40" y="-40" width="${W + 80}" height="${H + 80}">${lines}</mask>` : '')
    + objs.map((o) => o.under).join('') + late(under) + base + patches + tips + objs.map((o) => o.over).join('') + late(over) + extra
    + '</svg>';
}

/**
 * One { title, words, svg } per step of a knot (each also carries `to`, the lengths laid).
 * Throws, with everything checkKnot found, rather than draw a knot that is wrong.
 */
export function ropeSteps(knot) {
  const bad = checkKnot(knot);
  if (bad.length) throw new Error(`${knot?.id || 'knot'}: ${bad.join('; ')}`);
  const loose = layKnot(knot);
  const tight = layKnot(knot, { snug: true });
  const ends = stepEnds(knot, loose);
  return knot.steps.map((st, k) => {
    const id = `${knot.id}-${k + 1}`;
    if (st.snug) return { title: st.title, words: st.words, svg: picture(knot, tight, { to: tight.ropes.map((r) => r.len), id, label: st.title }), to: null };
    const nx = knot.steps[k + 1];
    return {
      title: st.title, words: st.words, to: ends[k],
      svg: picture(knot, loose, { to: ends[k], from: k ? ends[k - 1] : loose.ropes.map(() => 0), next: nx && !nx.snug ? ends[k + 1] : null, pull: Boolean(nx?.snug), id, label: st.title }),
    };
  });
}

/** The "What you need" card of a rope guide: a short piece of rope with its red working end (second: a second rope's color, look and ink). */
function ropeNeedSvg(note, label = 'a rope or a thick cord', second = null) {
  const ropes = second
    ? [{ pts: [[22, 46], [64, 24], [112, 46], [178, 30]], marks: '' }, { pts: [[178, 76], [136, 96], [88, 74], [22, 90]], marks: '', color: second.color, look: second.look, ink: second.ink }]
    : [{ pts: [[22, 84], [58, 48], [100, 78], [142, 44], [178, 66]], marks: '' }];
  const knot = { id: 'need', box: [200, 140], ropes, steps: [] };
  const lay = layKnot(knot);
  const text = (y, t, size) => `<text x="100" y="${y}" font-size="${size}" font-family="sans-serif" font-weight="700" text-anchor="middle" fill="${INK}">${esc(t)}</text>`;
  return picture(knot, lay, { to: lay.ropes.map((r) => r.len), id: 'need', label: second ? 'Two pieces of rope' : 'A piece of rope', extra: text(second ? 118 : 112, label, 10.5) + text(second ? 131 : 126, note, 8.5) });
}

/**
 * A guide (the shape guidekit.js gives) from knots: its "What you need" card, then every knot's
 * steps, one after the other.
 */
export function ropeGuide({ id, title, icon = '🪢', knots, need = 'A piece of rope or thick cord, about as long as your arm.', note = 'about as long as your arm', label, second }) {
  return {
    id, title, icon, name: 'knot',
    steps: [{ title: 'What you need', words: need, svg: ropeNeedSvg(note, label, second) }, ...knots.flatMap((k) => ropeSteps(k).map(({ title: t, words, svg }) => ({ title: t, words, svg, knot: k.id })))],
  };
}
