// The Royal Castle's moving things (maplife.js runs them): a knight on a white charger keeps
// watch, and now and then a green dragon swoops in and breathes fire at him; once it has had its
// roar, the knight lowers his lance and chases it off.
//
// The dragon is painted with the village's own toolkit (pixelkit.js): each part a shaded form
// lit from the upper left, belly plates, back spines, wings with fingers and a scalloped edge,
// a soft outline in a dark shade of its own colors. The knight rides the Wild West's horse
// (westart.js horseBuf) in a white coat, and his armor, plume, shield and lance are drawn onto
// each of the horse's poses before the whole is outlined, so he sits the horse as it moves.
// Pictures are made once and kept on small canvases (remade if the tablet drops them).

import { Buf, lostCanvas, scale2x, mix } from './pixelkit.js';
import { horseBuf, horseEdge, horsePose, HORSE } from './westart.js';
import { draw, partyAt, puff, sprite } from './maplife.js';

const FPS = 12.5;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- the dragon ----------

// dark to light
const SKIN = ['#11302a', '#18483a', '#1c5f47', '#207654', '#2a8e63', '#44a87a', '#8ad5ab'];
const BELLY = ['#8e5420', '#c8862c', '#eeb440', '#ffd87a', '#fff0be'];
const WEB = ['#7a2c1a', '#b4471e', '#e26a28', '#fb9444', '#ffbc74'];
const HORN = ['#7c6a52', '#c4b088', '#efe0b8', '#fffaf0'];
const MOUTH = ['#4a0e1c', '#8e1a2a', '#d0383c', '#ff8a86'];
const INK = '#1b1430';
// the outline: a dark shade of what it is round
const DRAGON_EDGE = { skin: ['#173f2a', '#0e2a1c'], belly: ['#8a4c1a', '#6a3414'], web: ['#6a2616', '#4e1a10'], horn: ['#6a5a46', '#4e4034'], mouth: ['#3a0a16', '#2a0610'], eye: ['#173f2a', '#0e2a1c'] };
// the eye: a glint, the yellow (two shades on its lower row), the pupil
const GREEN = { skin: SKIN, belly: BELLY, web: WEB, horn: HORN, mouth: MOUTH, eye: ['#ffffff', '#ffe066', '#ffd43b', '#f5b82e', INK], edge: DRAGON_EDGE };
// The Dragon King of the castle's secret show (mapshow.js): the same dragon in gold, with ruby
// wings and spines, a cream belly and a red eye.
const KING = {
  skin: ['#4a2a06', '#7a4806', '#a86a08', '#d08e0e', '#eeb422', '#ffd84e', '#fff3a6'],
  belly: ['#b8863a', '#e2bc6a', '#f8e2a4', '#fff6d6', '#ffffff'],
  web: ['#5c0f22', '#8e1a2e', '#c42a3a', '#e8505a', '#ff8a8a'],
  horn: HORN,
  mouth: MOUTH,
  eye: ['#ffffff', '#ff8787', '#f03e3e', '#c92a2a', INK],
  edge: { skin: ['#6a3e08', '#4a2a06'], belly: ['#a0702a', '#7a5018'], web: ['#5a0c1c', '#3e0812'], horn: DRAGON_EDGE.horn, mouth: DRAGON_EDGE.mouth, eye: ['#6a3e08', '#4a2a06'] },
};
let C = GREEN; // the colors the dragon is being painted in

const L3 = (() => { const v = [-0.42, -0.86, 0.34]; const n = Math.hypot(...v); return v.map((a) => a / n); })();
/** How lit a point of a rounded form is, 0..1, from where it is across the form (nx, ny: -1..1). */
const lit = (nx, ny) => { const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)); return Math.max(0, nx * L3[0] + ny * L3[1] + nz * L3[2]); };
/** A level of a ramp for a light 0..1 (cuts: the light where each step up begins). */
const level = (l, cuts) => { let i = 0; while (i < cuts.length && l >= cuts[i]) i += 1; return i; };

/** The nearest point of a polyline: its distance, where along it (t 0..1), and the offset to it. */
function nearest(pts, x, y) {
  let best = { d: Infinity, t: 0, dx: 0, dy: 0 };
  let acc = 0; const lens = []; let total = 0;
  for (let i = 1; i < pts.length; i += 1) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); lens.push(l); total += l; }
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; const l = lens[i - 1] || 1;
    const k = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / (l * l)));
    const qx = x0 + (x1 - x0) * k; const qy = y0 + (y1 - y0) * k; const d = Math.hypot(x - qx, y - qy);
    if (d < best.d) best = { d, t: (acc + k * l) / total, dx: x - qx, dy: y - qy, ux: (x1 - x0) / l, uy: (y1 - y0) / l };
    acc += l;
  }
  return best;
}
/** Points along a quadratic or cubic curve. */
function curve(p, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n; const u = 1 - t;
    if (p.length === 3) out.push([u * u * p[0][0] + 2 * u * t * p[1][0] + t * t * p[2][0], u * u * p[0][1] + 2 * u * t * p[1][1] + t * t * p[2][1]]);
    else out.push([u ** 3 * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t ** 3 * p[3][0], u ** 3 * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t ** 3 * p[3][1]]);
  }
  return out;
}
/** Is (x, y) inside a polygon? (cell centers) */
function inPoly(poly, x, y) {
  const px = x + 0.5; const py = y + 0.5; let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * The dragon's wing positions, facing right: the elbow E, the wrist W, the finger tips F (from
 * the front one back) and where the skin meets the back (B); the shoulder is SHOULDER. up, mid
 * (spread back, as it glides) and down.
 */
const WINGS = {
  up: { E: [42, 9], W: [38, -2], F: [[29, -3], [22, 0], [18, 6], [19, 14]], B: [27, 19] },
  mid: { E: [40, 13], W: [31, 9], F: [[17, 8], [11, 13], [12, 19], [19, 22]], B: [27, 21] },
  down: { E: [44, 24], W: [41, 32], F: [[43, 41], [37, 42], [31, 39], [28, 31]], B: [29, 24] },
};
const SHOULDER = [38, 18];

/** One wing into the buffer. far: the wing on the far side (behind the body, darker, only where nothing is drawn yet). */
function wing(b, pose, far) {
  const Wp = WINGS[pose];
  const o = far ? (pose === 'up' ? [6, -1] : [5, -2]) : [0, 0];
  const P = (p) => [p[0] + o[0], p[1] + o[1]];
  const J = P(SHOULDER); const E = P(Wp.E); const Wr = P(Wp.W); const F = Wp.F.map(P); const B = P(Wp.B);
  const dk = far ? 1 : 0;
  const put = (x, y, c, t) => { if (far && b.get(x, y)) return; b.set(x, y, c, t); };
  // the skin: a panel between each two fingers (and one between the arm, the last finger and the
  // back), each bitten out along its free edge
  const cells = new Map();
  const panel = (poly, a, c) => {
    const mx = (a[0] + c[0]) / 2; const my = (a[1] + c[1]) / 2;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const vx = mx - Wr[0]; const vy = my - Wr[1]; const vl = Math.hypot(vx, vy) || 1;
    const bx = mx + (vx / vl) * len * 0.22; const by = my + (vy / vl) * len * 0.22; const br = len * 0.54;
    const xs = poly.map((p) => p[0]); const ys = poly.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y += 1) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x += 1) {
      if (!inPoly(poly, x, y)) continue;
      if (Math.hypot(x + 0.5 - bx, y + 0.5 - by) < br) continue;
      cells.set(`${x},${y}`, [x, y]);
    }
  };
  for (let i = 0; i < F.length - 1; i += 1) panel([Wr, F[i], F[i + 1]], F[i], F[i + 1]);
  panel([J, E, Wr, F[F.length - 1], B], F[F.length - 1], B);
  const reach = Math.max(...F.map((f) => Math.hypot(f[0] - Wr[0], f[1] - Wr[1])));
  for (const [x, y] of cells.values()) {
    // the light comes through the skin near the arm; out toward the edge, and beside each finger, it is darker
    const fromWrist = Math.hypot(x + 0.5 - Wr[0], y + 0.5 - Wr[1]) / reach;
    const arm = nearest([J, E, Wr], x + 0.5, y + 0.5).d;
    const fold = Math.min(...F.map((f) => { const n = nearest([Wr, f], x + 0.5, y + 0.5); return n.d + (n.t > 0.98 ? 9 : 0); }));
    let l = 3.4 - fromWrist * 1.5 - (arm > 7 ? 0.5 : 0);
    if (fold < 1.5) l -= 0.7;
    if (pose === 'down') l -= 0.4;
    put(x, y, C.web[Math.max(0, Math.min(4, Math.round(l) - dk))], 'web');
  }
  // the bones: the arm (thick, lit along its top) and the fingers (thin and dark against the skin),
  // each poking a little past the edge like a claw
  const bone = (a, c, w, col, col2, over = 0) => {
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const n = Math.ceil(len * 2);
    for (let i = 0; i <= n + over * 2; i += 1) {
      const x = a[0] + ((c[0] - a[0]) * i) / n; const y = a[1] + ((c[1] - a[1]) * i) / n;
      put(Math.round(x), Math.round(y), col, 'skin');
      if (w > 1) put(Math.round(x), Math.round(y) + 1, col2, 'skin');
    }
  };
  for (const f of F) bone(Wr, f, 1, C.skin[1 + (far ? 0 : 1) - dk], null, 0.7);
  bone(J, E, 2, C.skin[4 - dk], C.skin[2 - dk]); bone(E, Wr, 2, C.skin[4 - dk], C.skin[2 - dk]);
  put(Wr[0], Wr[1], C.skin[5 - dk], 'skin');
  // the thumb: a little pale claw at the wrist
  if (!far) {
    const up = pose !== 'down';
    put(Wr[0] + 1, Wr[1] - (up ? 1 : 0), C.horn[2], 'horn'); put(Wr[0] + 2, Wr[1] - (up ? 1 : -1), C.horn[1], 'horn');
  }
}

/** A tube along a polyline, shaded across: r(t) its radius along it, paint(x, y, across, t) a cell. */
function tube(pts, r, paint, box) {
  const [x0, y0, x1, y1] = box;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
    const n = nearest(pts, x + 0.5, y + 0.5); const rr = r(n.t);
    if (n.d > rr) continue;
    // + on the underside of a line drawn left to right (the throat, the belly of the tail)
    let across = (n.ux * n.dy - n.uy * n.dx) / rr;
    if (n.ux < 0) across = -across;
    paint(x, y, across, n.t);
  }
}
const skinAt = (l, dk = 0) => C.skin[Math.max(0, 1 + level(l, [0.18, 0.38, 0.58, 0.78, 0.93]) - dk)];

/** The dragon facing right: wings 'up' | 'mid' | 'down', mouth open (roar) or shut. A Buf. */
function dragonBuf(wings, roar) {
  const b = new Buf(80, 50, 16);
  const put = (x, y, c, t) => b.set(x, y, c, t);
  // --- the far legs, behind everything (a step darker)
  paintArm(b, [[42, 23], [42, 27], [45, 28]], 1.7, 1);
  // --- the tail: thick at the hips, thin at the tip, the arrowhead on its end
  const tail = curve([[23, 25], [15, 37], [7, 20], [1, 26]], 26);
  tube(tail, (t) => 4.8 - t * 3.6, (x, y, across, t) => {
    if (across > 0.42 && t < 0.86) { put(x, y, Math.round(t * 46) % 3 === 0 ? C.belly[1] : across > 0.75 ? C.belly[2] : C.belly[3], 'belly'); return; }
    put(x, y, skinAt(lit(0, Math.max(-1, across * 1.1 - 0.05))), 'skin');
  }, [-4, 18, 26, 38]);
  const end = tail[tail.length - 1];
  spade(b, Math.round(end[0]), Math.round(end[1]));
  // --- the body: hips and barrel and a deep chest, the chest higher than the hips
  const torso = [{ cx: 28, cy: 24.5, rx: 8.5, ry: 6 }, { cx: 33, cy: 24.2, rx: 8.5, ry: 6.3 }, { cx: 39.5, cy: 21.6, rx: 5.8, ry: 6.1 }];
  for (let y = 12; y < 33; y += 1) for (let x = 16; x < 48; x += 1) {
    let best = null;
    for (const e of torso) { const nx = (x + 0.5 - e.cx) / e.rx; const ny = (y + 0.5 - e.cy) / e.ry; const d = nx * nx + ny * ny; if (d <= 1 && (!best || d < best.d)) best = { d, nx, ny }; }
    if (!best) continue;
    if (best.ny > 0.46) { put(x, y, x % 3 === 1 ? C.belly[1] : best.ny > 0.8 ? C.belly[2] : C.belly[3], 'belly'); continue; }
    put(x, y, skinAt(lit(best.nx * 0.6, best.ny * 1.05)), 'skin');
  }
  // --- the neck, curving up to the head; the throat in plates
  const neck = curve([[40, 20], [47.5, 18.5], [48, 9]], 16);
  tube(neck, (t) => 4.7 - t * 1.4, (x, y, across, t) => {
    if (across > 0.38) { put(x, y, Math.round(t * 16) % 3 === 0 ? C.belly[1] : C.belly[3], 'belly'); return; }
    put(x, y, skinAt(lit(0.15, -across)), 'skin');
  }, [34, 4, 54, 28]);
  // --- the head
  paintHead(b, roar);
  // --- the near legs: the hind leg trails back as it flies, the front one is tucked up
  paintLeg(b, [[26.5, 28.5], [25, 32], [22, 34], [19, 35]], 3, 0);
  paintArm(b, [[39, 23], [39, 28], [42.5, 29]], 1.9, 0);
  // --- no lone pixels of a shade in the middle of another
  despeckle(b, 'skin');
  // --- spines down the back, from the head to the end of the tail
  spines(b);
  // --- the wings: the far one only where nothing else is, the near one over all
  if (wings === 'up') wing(b, wings, true);
  wing(b, wings, false);
  return b;
}

/** A pixel of a material whose four neighbors all share one other color of it takes that color. */
function despeckle(b, tag) {
  const marks = [];
  b.each((x, y) => {
    if (b.tag(x, y) !== tag) return;
    const c = b.get(x, y);
    const ns = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => (b.tag(x + dx, y + dy) === tag ? b.get(x + dx, y + dy) : null));
    if (ns.includes(c) || ns.some((n) => !n)) return;
    const count = new Map(); for (const n of ns) count.set(n, (count.get(n) || 0) + 1);
    const [top, k] = [...count.entries()].sort((a, b2) => b2[1] - a[1])[0];
    if (k >= 3) marks.push([x, y, top]);
  });
  for (const [x, y, c] of marks) b.set(x, y, c, tag);
}

// the spade on the end of the tail, pointing left; its right column joins the tail (v light, o, O shade)
const SPADE = ['......o.', '...vvoo.', '.vvoooo.', 'vooooooo', '.oOOOOO.', '...OOOO.', '......O.'];
function spade(b, x, y) {
  SPADE.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) if (r[i] !== '.') b.set(x - 7 + i, y - 3 + j, C.web[{ v: 4, o: 3, O: 2 }[r[i]]], 'web'); });
}

/** A hind leg: thigh, shin, foot along pts, r the thigh's radius; dk 1 for the far one (only where empty). */
function paintLeg(b, pts, r, dk) {
  const set = (x, y, c, t) => { if (dk && b.get(x, y)) return; b.set(x, y, c, t); };
  // the thigh: a round haunch
  const [hx, hy] = pts[0];
  for (let y = Math.floor(hy - r - 1); y <= hy + r + 1; y += 1) for (let x = Math.floor(hx - r - 1); x <= hx + r + 1; x += 1) {
    const nx = (x + 0.5 - hx) / (r + 0.6); const ny = (y + 0.5 - hy) / (r + 0.6);
    if (nx * nx + ny * ny > 1) continue;
    set(x, y, skinAt(Math.min(1, lit(nx * 0.7, ny) + 0.12), dk), 'skin');
  }
  const leg = pts.slice(1);
  tube(leg, (t) => 1.7 - t * 0.6, (x, y, across, t) => set(x, y, skinAt(lit(0, -across) * 0.95 + 0.05, dk), 'skin'), [Math.floor(Math.min(...pts.map((p) => p[0]))) - 3, Math.floor(hy), Math.ceil(Math.max(...pts.map((p) => p[0]))) + 3, Math.ceil(Math.max(...pts.map((p) => p[1]))) + 3]);
  // claws trailing from the foot
  const [fx, fy] = pts[pts.length - 1];
  for (const [dx, dy] of [[-1, 0], [-1, 1], [0, 1]]) set(Math.round(fx) + dx, Math.round(fy) + dy, dk ? C.horn[0] : C.horn[1 + (dx === 0 ? 1 : 0)], 'horn');
}
/** A foreleg tucked up under the chest, its claws curled. */
function paintArm(b, pts, r, dk) {
  const set = (x, y, c, t) => { if (dk && b.get(x, y)) return; b.set(x, y, c, t); };
  tube(pts, (t) => r - t * 0.5, (x, y, across) => set(x, y, skinAt(lit(0, -across) * 0.9, dk), 'skin'), [34, 18, 50, 34]);
  const [fx, fy] = pts[pts.length - 1];
  set(Math.round(fx) + 1, Math.round(fy), dk ? C.horn[0] : C.horn[2], 'horn');
  set(Math.round(fx) + 1, Math.round(fy) + 1, dk ? C.horn[0] : C.horn[1], 'horn');
}

function paintHead(b, roar) {
  const put = (x, y, c, t) => b.set(x, y, c, t);
  const lift = roar ? -1 : 0; // the head goes up a little as it roars
  const skull = { cx: 50.5, cy: 8.3 + lift, rx: 5.4, ry: 4.8 };
  const snout = { cx: 56.5, cy: 9.6 + lift, rx: 5, ry: 3 };
  const jaw = roar ? { cx: 55, cy: 15, rx: 5, ry: 1.7, tilt: 0.28 } : { cx: 55.5, cy: 11.8, rx: 5.6, ry: 1.7, tilt: 0 };
  // the far horn first, a step darker
  horn(b, 51, 3 + lift, 1);
  // the jaw, under the snout: pale beneath
  for (let y = 8; y < 20; y += 1) for (let x = 46; x < 63; x += 1) {
    const ry = y + 0.5 - jaw.cy - (x + 0.5 - jaw.cx) * jaw.tilt;
    const nx = (x + 0.5 - jaw.cx) / jaw.rx; const ny = ry / jaw.ry;
    if (nx * nx + ny * ny > 1) continue;
    put(x, y, ny > 0.1 ? C.belly[ny > 0.6 ? 2 : 3] : skinAt(lit(nx * 0.5, 0.3)), ny > 0.1 ? 'belly' : 'skin');
  }
  // the open mouth: dark inside, a tongue
  if (roar) {
    for (let y = 9; y < 18; y += 1) for (let x = 51; x < 62; x += 1) {
      const top = 10.8; const bot = 12.8 + (x - 51) * 0.3;
      if (y + 0.5 < top || y + 0.5 > bot) continue;
      put(x, y, y >= 13 && x < 58 ? C.mouth[3] : x < 54 ? C.mouth[0] : C.mouth[1], 'mouth');
    }
  }
  for (const e of [skull, snout]) for (let y = 2; y < 16; y += 1) for (let x = 44; x < 63; x += 1) {
    const nx = (x + 0.5 - e.cx) / e.rx; const ny = (y + 0.5 - e.cy) / e.ry;
    if (nx * nx + ny * ny > 1) continue;
    if (!roar && ny > 0.55 && e === snout) continue; // the jaw shows under the snout
    put(x, y, skinAt(lit(nx * 0.55, ny)), 'skin');
  }
  if (roar) {
    // fangs down from the upper jaw, and up from the lower one
    put(59, 11 + lift + 1, '#ffffff', 'horn'); put(56, 11 + lift + 1, '#ffffff', 'horn');
    put(58, 15, '#f4ecdc', 'horn'); put(55, 14, '#f4ecdc', 'horn');
  } else {
    // the line of the mouth, turned up at the back in a grin, and a fang peeking out
    for (let x = 53; x < 62; x += 1) put(x, 11, C.skin[0], 'skin');
    put(52, 10, C.skin[0], 'skin');
    put(59, 12, '#ffffff', 'horn');
  }
  // the eye, big and bright, under a heavy brow
  const ey = 7 + lift;
  put(51, ey, C.eye[0], 'eye'); put(52, ey, C.eye[1], 'eye'); put(53, ey, C.eye[4], 'eye');
  put(51, ey + 1, C.eye[2], 'eye'); put(52, ey + 1, C.eye[3], 'eye'); put(53, ey + 1, C.eye[4], 'eye');
  for (let x = 50; x <= 54; x += 1) put(x, ey - 1, C.skin[x < 52 ? 2 : 1], 'skin');
  put(54, ey, C.skin[1], 'skin');
  // the nostril, a light along the snout
  put(61, 8 + lift, C.skin[0], 'skin');
  for (let x = 56; x <= 58; x += 1) put(x, 7 + lift, C.skin[5], 'skin');
  put(49, 5 + lift, C.skin[5], 'skin'); put(50, 5 + lift, C.skin[6], 'skin');
  // the near horn, sweeping back from the top of the head
  horn(b, 49, 4 + lift, 0);
  // the frill behind the jaw: orange, like the wings
  for (const [x, y, k] of [[46, 9, 3], [45, 10, 3], [46, 10, 2], [44, 11, 2], [45, 11, 2]]) put(x, y + lift, C.web[k], 'web');
}
// a horn, from its tip (top left) back to its root on the head (bottom right): h light, H, j shade
const HORN_ROWS = ['h......', 'Hh.....', '.HHhh..', '..jjHHh', '....jjH'];
/** A horn with its root at (x, y); dk 1 for the far one (a step darker, only where nothing is drawn). */
function horn(b, x, y, dk) {
  HORN_ROWS.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) {
    if (r[i] === '.') continue;
    const X = x - 6 + i; const Y = y - 3 + j;
    if (dk && b.get(X, Y)) continue;
    b.set(X, Y, C.horn[Math.max(0, { h: 3, H: 2, j: 1 }[r[i]] - dk)], 'horn');
  } });
}

/** Orange spines along the top of the neck, the back and the tail. */
function spines(b) {
  for (let x = -2; x < 47; x += 1) {
    let top = null;
    for (let y = -2; y < 40; y += 1) { const t = b.tag(x, y); if (t === 'skin' || t === 'belly') { top = y; break; } }
    if (top === null) continue;
    const on = x > 18 ? (x % 4 === 2) : (x % 3 === 0);
    if (!on || x > 45 || x < -1) continue;
    const big = x > 22 && x < 45 ? 2 : 1;
    b.set(x, top - 1, C.web[3], 'web');
    if (big > 1) { b.set(x, top - 2, C.web[4], 'web'); b.set(x + 1, top - 1, C.web[2], 'web'); }
  }
}

/** The dragon's outline: a dark shade of each part's own color. */
function dragonOutline(tag, side) {
  const t = (tag || 'skin').split(':')[0];
  const e = C.edge[t] || C.edge.skin;
  return side === 'bottom' || side === 'right' ? e[1] : e[0];
}

// ---------- shared with rainbowlife.js ----------

/** A picture kept in memory, not on the GPU: the tablet can wipe GPU canvases (pixelkit.js lostCanvas). */
export function mem(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  return [c, g];
}
/** A buffer onto a canvas of its own (x0, y0: the buffer's corner in the canvas), mirrored if flip. */
export function toCanvas(b, x0, y0, w, h, flip) {
  const [c, g] = mem(w, h);
  b.each((x, y) => { const col = b.get(x, y); if (!col) return; const X = x0 + x; g.fillStyle = col; g.fillRect(flip ? w - 1 - X : X, y0 + y, 1, 1); });
  return c;
}
/** The box round everything a set of buffers has drawn. */
export function bounds(bufs) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const b of bufs) b.each((x, y) => { if (b.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } });
  return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** The same drawing in a buffer with more room round it (pad cells on every side). */
export function roomy(src, pad) {
  const b = new Buf(src.W - src.pad * 2, src.H - src.pad * 2, pad);
  src.each((x, y) => { const c = src.get(x, y); if (c) b.set(x, y, c, src.tag(x, y)); });
  return b;
}
/** A soft shadow on the grass under a horse (as the West's horses have): cx the middle of the horse, gy its hoof row. */
export function hoofShadow(ctx, cx, gy, rx = 11) {
  const x = Math.round(cx); const y = Math.round(gy);
  ctx.fillStyle = 'rgba(16,44,26,0.13)';
  ctx.fillRect(x - rx + 3, y - 1, rx * 2 - 6, 1); ctx.fillRect(x - rx, y, 3, 2); ctx.fillRect(x + rx - 3, y, 3, 2); ctx.fillRect(x - rx + 3, y + 2, rx * 2 - 6, 1);
  ctx.fillStyle = 'rgba(16,44,26,0.24)';
  ctx.fillRect(x - rx + 3, y, rx * 2 - 6, 2);
}

// ---------- the knight on his charger ----------

// The horse: the West's rig in a white coat, a silvery mane.
const CHARGER = { A: '#ffffff', B: '#e9e9f3', C: '#c6c6da', D: '#9494b0', M: '#c8c8dc', N: '#f2f2fa', U: '#b0a4b6', low: ['#dedeea', '#b6b6ca', '#8e8eaa'], hoof: ['#5a5468', '#2a2636'], edge: ['#8a8aa6', '#5c5c7c'] };
// dark to light
const STEEL = ['#363b58', '#575f7e', '#848daa', '#b4bcd2', '#dfe4ef', '#ffffff'];
const PLUME = ['#7a1424', '#b8202e', '#e03131', '#ff6b6b', '#ffa8a8'];
const TABARD = ['#1c2768', '#2c40a8', '#4c6ef5', '#7f9cff'];
const GOLD = ['#8a5a14', '#d49a1c', '#ffd43b', '#fff3a8'];
const WOOD = ['#4a2c18', '#7a4a2a', '#a8703e', '#d09a5e'];
const RIDER_EDGE = { steel: ['#4c5272', '#2c3048'], cloth: ['#1c2768', '#121a48'], red: ['#7a1424', '#520c18'], gold: ['#8a5a14', '#5e3c0c'], wood: ['#3a2212', '#26160c'], white: ['#9a9aae', '#6a6a82'] };

/** Letter rows into the buffer at (x, y): pal maps a letter to [color, tag]; under: only where nothing is drawn. */
function rows(b, x, y, grid, pal, under = false) {
  grid.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) {
    const p = pal[r[i]]; if (!p) continue;
    if (under && b.get(x + i, y + j)) continue;
    b.set(x + i, y + j, p[0], p[1]);
  } });
}
const KPAL = {
  a: [STEEL[5], 'steel'], b: [STEEL[4], 'steel'], c: [STEEL[3], 'steel'], d: [STEEL[2], 'steel'], e: [STEEL[1], 'steel'], k: [STEEL[0], 'steel'],
  r: [PLUME[3], 'red'], R: [PLUME[2], 'red'], q: [PLUME[1], 'red'], v: [PLUME[4], 'red'],
  t: [TABARD[2], 'cloth'], T: [TABARD[1], 'cloth'], u: [TABARD[3], 'cloth'], U: [TABARD[0], 'cloth'],
  g: [GOLD[2], 'gold'], G: [GOLD[1], 'gold'], h: [GOLD[3], 'gold'],
  w: [WOOD[2], 'wood'], W: [WOOD[1], 'wood'], x: [WOOD[3], 'wood'],
  s: ['#ffffff', 'white'], S: ['#d8d8e6', 'white'],
};
// the helmet (a great helm, the visor slit to the front), the plume streaming back over it
const HELM = ['..abbc.', '.abbbcc', 'abbbccc', 'abbkkkk', 'bbccccd', '.bccdd.'];
const PLUME_UP = ['...vr..', '..rRRr.', '.rRqRq.', 'rRq....', 'q......'];
const PLUME_RUN = ['......vrr.', '...rrRRRr.', '.rRRqqRRq.', 'rqq.......'];
// the shield on his left arm: blue with a gold cross, a point at the bottom
const SHIELD = ['uttgtT', 'uttgtT', 'gggggg', 'uttgtT', 'uttgtT', '.ttgT.', '.ttgT.', '..tT..'];

/**
 * The knight on his horse, facing right, in one of the rig's poses. side 'L': we see his left
 * side (the shield toward us, the lance in his far hand); 'R': his right (the lance toward us,
 * the shield on the far side), which is drawn facing right too and mirrored to face left, so
 * shield and lance stay in the hands they belong in. lance 'up' (at rest, a pennant on it) or
 * 'couch' (lowered for the charge).
 */
function knightBuf(pose, side, lance) {
  const P = horsePose(pose);
  const b = roomy(horseBuf(CHARGER, pose, true), 26);
  const dy = P.dy || 0;
  const run = pose.startsWith('gallop');
  const lean = run ? 1 : 0;
  const sx = 16; const sy = 9 + dy; // the saddle, where he sits
  const near = side === 'L' ? 'shield' : 'lance';
  // the saddle cloth: red with a gold hem, over the horse's back under his leg
  for (let y = sy; y <= sy + 5; y += 1) for (let x = sx - 4; x <= sx + 4; x += 1) {
    if (b.tag(x, y) !== 'coat') continue;
    if ((y === sy + 5 && (x === sx - 4 || x === sx + 4))) continue;
    b.set(x, y, y === sy + 5 ? GOLD[2] : y === sy + 4 ? PLUME[1] : x === sx - 4 ? PLUME[3] : PLUME[2], y === sy + 5 ? 'gold' : 'red');
  }
  // the saddle: the cantle behind him, the pommel in front
  b.set(sx - 3, sy - 1, WOOD[2], 'wood'); b.set(sx - 3, sy, WOOD[1], 'wood'); b.set(sx + 3, sy - 1, WOOD[2], 'wood');
  for (let x = sx - 2; x <= sx + 2; x += 1) b.set(x, sy, WOOD[1], 'wood');
  // the lance: upright with a pennant at rest, or lowered and pointing ahead over the horse's neck
  const lanceUp = () => {
    const lx = sx + 4 + lean;
    for (let y = sy - 22; y <= sy + 6; y += 1) {
      const c = y < sy - 20 ? STEEL[4] : (y % 3 === 0 ? WOOD[1] : WOOD[2]);
      const t = y < sy - 20 ? 'steel' : 'wood';
      if (near === 'lance') b.set(lx, y, c, t); else if (!b.get(lx, y)) b.set(lx, y, c, t);
    }
    b.set(lx, sy - 23, STEEL[5], 'steel');
    // the pennant: red and white, two tails streaming back
    rows(b, lx - 5, sy - 21, ['.uttg', 'ttTTg', '.T.Tg'], KPAL, near !== 'lance');
  };
  const lanceCouched = () => {
    // from behind his elbow to well past the horse's nose (the tip, sx + 31, is what the charge
    // measures). Held in his far hand it passes behind the horse's head and neck: only where
    // nothing is drawn yet. In his near hand it is thin past his grip and angled to clear the
    // horse's eye and muzzle.
    const behind = near !== 'lance';
    const put = (x, y, c, t) => { if (!behind || !b.get(x, y)) b.set(x, y, c, t); };
    const x0 = sx - 4; const y0 = sy - 6; const x1 = sx + 31; const y1 = sy - 1;
    const n = x1 - x0;
    for (let i = 0; i <= n; i += 1) {
      const x = x0 + i; const y = Math.round(y0 + ((y1 - y0) * i) / n);
      const tip = i > n - 3;
      put(x, y, tip ? (i === n ? STEEL[3] : STEEL[5]) : (x % 3 === 0 ? WOOD[1] : WOOD[3]), tip ? 'steel' : 'wood');
      if (!tip && i > 3 && x < sx + 9) put(x, y + 1, WOOD[1], 'wood');
    }
    // the vamplate: a steel guard where he holds it
    put(sx + 3, sy - 6, STEEL[4], 'steel'); put(sx + 3, sy - 4, STEEL[2], 'steel'); put(sx + 3, sy - 5, STEEL[3], 'steel');
  };
  if (lance === 'couch' && near === 'shield') lanceCouched();
  if (lance === 'up' && near === 'shield') lanceUp();
  // his legs: the near one down the horse's side, in the stirrup; the far one is behind the horse
  rows(b, sx - 1, sy - 1, ['ccb..', '.cddc', '..ddc', '..dc.', '..dc.', '..kke', '.kkke'], KPAL);
  // his body: steel arms and shoulders, the blue tabard (a gold cross on it when it faces us)
  const body = side === 'R'
    ? ['.bbcd.', 'bbccdd', 'bttgTd', 'tggggT', 'bttgTd', '.ttgT.', 'GhGGGG']
    : ['.bbcd.', 'bbccdd', 'bttTTd', 'tttTTT', 'bttTTd', '.ttTT.', 'GhGGGG'];
  rows(b, sx - 3 + lean, sy - 7, body, KPAL);
  // the far arm: the shield's edge peeking out in front of him (side R), or his hand on the lance (side L)
  if (side === 'R') rows(b, sx + 3 + lean, sy - 6, ['TU', 'gU', 'TU', 'TU', 'U.'], KPAL, true);
  // his head: the helm, the plume
  rows(b, sx - 3 + lean * 2, sy - 13, HELM, KPAL);
  if (run) rows(b, sx - 7 + lean * 2, sy - 16, PLUME_RUN, KPAL, true);
  else rows(b, sx - 5, sy - 17, PLUME_UP, KPAL, true);
  if (side === 'L') {
    // the shield on his near arm, over his side and hip
    rows(b, sx - 4 + lean, sy - 6, SHIELD, KPAL);
    // the far hand on the lance, or tucked
    b.set(sx + 3 + lean, sy - 4, STEEL[3], 'steel');
  } else {
    if (lance === 'up') lanceUp();
    else lanceCouched();
    // his near arm, out to the lance: shoulder, elbow, gauntlet
    rows(b, sx - 1 + lean, sy - 6, lance === 'up' ? ['bc...', '.cc..', '..cd.', '...bd'] : ['bc...', '.ccd.', '..bcd'], KPAL);
  }
  return b;
}
function knightOutline(tag, side) {
  const t = (tag || '').split(':')[0];
  const e = RIDER_EDGE[t];
  if (!e) return horseEdge(CHARGER)(tag, side);
  return side === 'bottom' || side === 'right' ? e[1] : e[0];
}

/** The knight's poses: at the post, trotting back, galloping in the charge (lance lowered). */
export const KNIGHT_LOOKS = {
  stand: [['stand', 'up']],
  trot: [1, 2, 3, 4].map((i) => [`trot${i}`, 'up']),
  charge: [1, 2, 3, 4].map((i) => [`gallop${i}`, 'couch']),
};
let knightGeoKept = null;
/**
 * The knight's drawings and their measures, worked out once without any canvas: w x h (all one
 * size), foot: where the ground under the middle of the horse is in the picture facing left (0)
 * and right (1), bang: where the "!" goes when the dragon comes.
 */
export function knightGeo() {
  if (knightGeoKept) return knightGeoKept;
  const made = {}; const all = [];
  for (const [name, list] of Object.entries(KNIGHT_LOOKS)) {
    made[name] = [0, 1].map((facing) => list.map(([pose, lance]) => { const b = knightBuf(pose, facing ? 'L' : 'R', lance); b.outline(knightOutline); all.push(b); return b; }));
  }
  const box = bounds(all);
  // the middle of the horse between its hooves, on the ground (the rig's hooves stand on row 28)
  const mid = 17.5 - box.x0; const ground = HORSE.ground + 1 - box.y0;
  // the "!" when the dragon comes: up over the back of his plume
  const bang = 10 - box.x0; const bangY = -16 - box.y0;
  knightGeoKept = { made, box, w: box.w, h: box.h, foot: [{ x: box.w - mid, y: ground }, { x: mid, y: ground }], bang: [{ x: box.w - 3 - bang, y: bangY }, { x: bang, y: bangY }] };
  return knightGeoKept;
}
let knightKept = null;
/** The knight's pictures, looks[name][facing][i] (facing 0 left: his right side, drawn facing right and mirrored), with knightGeo's measures. */
export function knightFrames() {
  if (knightKept && !lostCanvas(knightKept.looks.stand[0][0])) return knightKept;
  const G = knightGeo(); const { box } = G;
  const looks = {};
  for (const [name, byFacing] of Object.entries(G.made)) looks[name] = byFacing.map((list, facing) => list.map((b) => toCanvas(b, -box.x0, -box.y0, box.w, box.h, !facing)));
  knightKept = { looks, w: G.w, h: G.h, foot: G.foot, bang: G.bang };
  return knightKept;
}
// How far the knight reaches ahead of the middle of his horse: its nose, and the tip of the lowered lance.
const NOSE = 18;
const LANCE = 31;

// the eye's yellow (paintHead), which still shines at night
const EYE_GLOW = [[52, 7, '#ffe066'], [51, 8, '#ffd43b'], [52, 8, '#f5b82e']];
const DRAGON_LOOKS = ['up', 'mid', 'down'].flatMap((w) => [[w, false], [w, true]]);
let dragonGeoKept = null;
/**
 * The dragon's drawings and their measures, worked out once without any canvas: w x h (all one
 * size), mouth: where its fire comes from in the picture facing left (0) and right (1), snout:
 * the tip of its nose, feet: the bottom of its body.
 */
export function dragonGeo() {
  if (dragonGeoKept) return dragonGeoKept;
  const bufs = DRAGON_LOOKS.map(([w, r]) => { const b = dragonBuf(w, r); b.outline(dragonOutline); return b; });
  const box = bounds(bufs);
  const mx = 60 - box.x0; const my = 13 - box.y0; const sx = 62 - box.x0;
  // its eye's three warm yellow pixels ([x, y, color] in the picture), eye[facing][roar]: the head
  // goes up a pixel as it roars
  const eye = (facing, roar) => EYE_GLOW.map(([x, y, c]) => { const X = x - box.x0; return [facing ? X : box.w - 1 - X, y - roar - box.y0, c]; });
  dragonGeoKept = { bufs, box, w: box.w, h: box.h, mouth: [{ x: box.w - 1 - mx, y: my }, { x: mx, y: my }], snout: [{ x: box.w - 1 - sx }, { x: sx }], feet: 35 - box.y0, eye: [0, 1].map((f) => [eye(f, 0), eye(f, 1)]) };
  return dragonGeoKept;
}
let dragonKept = null;
/** The dragon's pictures: fly[facing][wings] and roar[facing][wings] (facing 0 left, 1 right; wings 0 up, 1 mid, 2 down), with dragonGeo's measures. */
export function dragonFrames() {
  if (dragonKept && !lostCanvas(dragonKept.fly[0][0])) return dragonKept;
  const G = dragonGeo(); const { box } = G;
  const pic = (i, facing) => toCanvas(G.bufs[i], -box.x0, -box.y0, box.w, box.h, !facing);
  const out = { w: G.w, h: G.h, mouth: G.mouth, snout: G.snout, feet: G.feet, eye: G.eye, fly: [[], []], roar: [[], []] };
  for (const facing of [0, 1]) for (let k = 0; k < 3; k += 1) { out.fly[facing].push(pic(k * 2, facing)); out.roar[facing].push(pic(k * 2 + 1, facing)); }
  dragonKept = out;
  return out;
}

/** A one-pixel rim of light just inside the outline on the lit side (top, left), and of shade on the other. */
export function rim(b) {
  const edge = (x, y) => !b.get(x, y) || String(b.tag(x, y)).endsWith(':edge');
  const marks = [];
  b.each((x, y) => {
    const c = b.get(x, y); const t = b.tag(x, y);
    if (!c || edge(x, y) || t === 'eye' || t === 'mouth') return;
    if (edge(x, y - 1) || edge(x - 1, y)) marks.push([x, y, mix(c, '#fffbe6', 0.3)]);
    else if (edge(x, y + 1) || edge(x + 1, y)) marks.push([x, y, mix(c, '#2a1406', 0.22)]);
  });
  for (const [x, y, c] of marks) b.set(x, y, c);
}
let kingGeoKept = null;
/**
 * The Dragon King of the castle's secret show (mapshow.js): the dragon in gold (KING), worked
 * out once without any canvas. At scale 2 it is twice the size with pixels as small as the
 * map's: the painting is smoothed up (scale2x) before its outline goes on, so its edges are fine
 * and its outline one pixel, and a rim of light and shade one pixel wide runs inside the outline.
 * In the picture facing left: mouth, where its fireworks come from; seat, the top of its back
 * behind the wings, where the buddy rides.
 */
export function kingGeo(scale = 2) {
  if (kingGeoKept?.scale === scale) return kingGeoKept;
  const was = C;
  C = KING;
  let bufs;
  try {
    bufs = DRAGON_LOOKS.map(([w, r]) => { let b = dragonBuf(w, r); if (scale === 2) b = scale2x(b); b.outline(dragonOutline); if (scale === 2) rim(b); return b; });
  } finally { C = was; }
  const box = bounds(bufs);
  // a cell of the drawing facing right, in the picture facing left
  const at = (x, y) => ({ x: box.w - 1 - (Math.floor((x + 0.5) * scale) - box.x0), y: Math.floor((y + 0.5) * scale) - box.y0 });
  const down = bufs[4]; const col = Math.floor(32.5 * scale);
  let top = 0;
  while (top < 99 * scale && !['skin', 'belly'].includes(down.tag(col, top))) top += 1;
  kingGeoKept = { scale, bufs, box, w: box.w, h: box.h, mouth: at(60, 13), seat: { x: box.w - 1 - (col - box.x0), y: top - box.y0 } };
  return kingGeoKept;
}
let kingKept = null;
/** The Dragon King's pictures, facing left: fly[wings] and roar[wings] (wings 0 up, 1 mid, 2 down), with kingGeo's measures. */
export function kingFrames(scale = 2) {
  if (kingKept?.scale === scale && !lostCanvas(kingKept.fly[0])) return kingKept;
  const G = kingGeo(scale); const { box } = G;
  const pic = (i) => toCanvas(G.bufs[i], -box.x0, -box.y0, box.w, box.h, true);
  kingKept = { scale, w: G.w, h: G.h, mouth: G.mouth, seat: G.seat, fly: [0, 2, 4].map(pic), roar: [1, 3, 5].map(pic) };
  return kingKept;
}

// ---------- the life ----------

// Where the old letter sprites stood: the knight's box was 27 x 23 with its hooves on its last
// row, so the middle of the horse is 13.5 in from the post and the ground 22 down from it.
const POST_MID = 13.5;
const POST_GROUND = 22;
// The fire stops short of the knight: the gap from the dragon's mouth to the horse's nose (as before).
const FIRE_GAP = 56;
// ...and aims at the horse's head and the knight's shield, this high over the ground
const FIRE_HIGH = 20;
// How far below the dragon's feet the knight's horse stands when it rides up to it
const BELOW = 4;
const BANG = () => sprite(['y', 'y', 'y', '.', 'y']);

/**
 * A knight on horseback keeps watch. A dragon swoops in and breathes fire; once it has had its
 * roar, the knight lowers his lance and chases it away.
 */
export function castleLife(m) {
  const post = m.knightPost;
  const home = { x: post.x + POST_MID, y: post.y + POST_GROUND };
  // the knight: x the middle of his horse, y the ground under it
  const knight = { x: home.x, y: home.y, dir: post.side < 0 ? 1 : -1, run: false };
  let dragon = null;
  const flames = []; // the dragon's breath, and smoke, which drift on after the dragon goes
  let next = 3000;
  const BREATH = Math.round(FPS * 2.6); // frames of fire
  let bang = null;
  let eyeAt = null; // where the dragon's eye was drawn this frame, for the night's glow
  const D = () => dragonGeo();
  const moveTo = (tx, ty, speed) => {
    const dx = tx - knight.x;
    const dy = ty - knight.y;
    const d = Math.hypot(dx, dy);
    if (d < speed) { knight.x = tx; knight.y = ty; return true; }
    knight.x += (dx / d) * speed;
    knight.y += (dy / d) * speed;
    if (Math.abs(dx) > 1) knight.dir = dx > 0 ? 1 : -1;
    return false;
  };
  // fire: white hot at the mouth, then yellow, orange, red, and out as smoke (lit: only what burns)
  const fire = (ctx, lit) => {
    for (const f of flames) {
      const k = f.life / f.max;
      if (f.smoke) { if (!lit) puff(ctx, f.x, f.y, 1 + k * 1.5, '#ced4da', '#868e96'); continue; }
      const r = 1 + k * 3;
      if (k > 0.85) { if (!lit) puff(ctx, f.x, f.y, r, '#868e96'); } else puff(ctx, f.x, f.y, r, k < 0.2 ? '#ffd43b' : k < 0.45 ? '#ff922b' : k < 0.7 ? '#f03e3e' : '#c92a2a', null);
    }
    for (const f of flames) {
      const k = f.life / f.max;
      if (!f.smoke && k < 0.5) puff(ctx, f.x, f.y, Math.max(0.5, 1.2 - k * 2), k < 0.15 ? '#fff9db' : '#ffe066');
    }
  };
  // the dragon's mouth and the tip of its snout (face 1: turned to the right)
  const mouth = (d) => { const p = D().mouth[d.face > 0 ? 1 : 0]; return { x: d.x + p.x, y: d.y + p.y }; };
  return {
    step(t, view) {
      const { w: DW } = D();
      for (const f of flames) {
        f.x += f.vx; f.y += f.vy; f.life += 1;
        f.vx *= f.smoke ? 0.96 : 0.93;
        f.vy = f.smoke ? f.vy * 0.95 - 0.04 : f.vy + 0.03;
      }
      for (let i = flames.length - 1; i >= 0; i -= 1) if (flames[i].life > flames[i].max) flames.splice(i, 1);
      if (!dragon && t > next) {
        // it comes in from the far side and faces the knight, if the knight is in sight: its fire
        // at the height of the horse's head, stopping short of its nose
        const face = post.side < 0 ? -1 : 1;
        const mid = home.y - POST_GROUND + 11;
        const near = mid > view.top + 21 && mid < view.bottom - 19;
        const F = D(); const mo = F.mouth[face > 0 ? 1 : 0];
        const mouthY = near ? home.y - FIRE_HIGH + rand(-4, 4) : rand(view.top + 35, Math.max(view.top + 36, view.bottom - 60));
        const y = mouthY - mo.y;
        const nose = home.x - face * NOSE;
        const stopX = nose - face * FIRE_GAP - mo.x;
        dragon = { x: face > 0 ? -DW - 10 : m.aw + 10, y, base: y, face, stopX, phase: 'in', t: 0, breath: 0 };
      }
      knight.alarm = dragon && (dragon.phase === 'in' || dragon.phase === 'fire') && dragon.x > -DW / 2 && dragon.x < m.aw - DW / 2;
      if (!dragon) {
        knight.run = !moveTo(home.x, home.y, 1);
        if (!knight.run) knight.dir = post.side < 0 ? 1 : -1;
        return;
      }
      const d = dragon;
      d.t += 1;
      if (d.phase === 'in') {
        d.x += d.face * 2.2;
        d.y = d.base + Math.sin(d.t / 5) * 4;
        if (d.face * (d.x - d.stopX) >= 0) { d.phase = 'fire'; d.breath = 0; }
      } else if (d.phase === 'fire') {
        d.y = d.base + Math.sin(d.t / 5) * 2;
        d.breath += 1;
        // a breath in (mouth open), then a long roaring stream of fire at the knight
        const p = mouth(d);
        if (d.breath > 4 && d.breath < BREATH) {
          for (let i = 0; i < 3; i += 1) flames.push({ x: p.x + d.face, y: p.y + rand(-1, 1), vx: d.face * rand(2.4, 3.6), vy: rand(0, 1.1), life: 0, max: Math.floor(rand(9, 15)) });
        }
        if (d.breath >= BREATH + 6) d.phase = 'hover';
      } else if (d.phase === 'hover') {
        d.y = d.base + Math.sin(d.t / 5) * 4;
        // smoke curls up from its nostrils
        if (d.t % 6 === 0) { const p = mouth(d); flames.push({ x: p.x + d.face, y: p.y - 5, vx: d.face * rand(0, 0.4), vy: -0.3, life: 0, max: 14, smoke: true }); }
      } else {
        d.x += d.face * 3.2; d.y -= 1.6;
        if (d.x > m.aw + 40 || d.x < -DW - 40) { dragon = null; next = t + rand(18000, 28000); }
      }
      // where the knight rides up to: his lance's tip at the end of its snout, his horse a little
      // below its feet
      const front = () => { const F = D(); return { x: d.x + F.snout[d.face > 0 ? 1 : 0].x + d.face * (LANCE - 3), y: d.y + F.feet + BELOW }; };
      if (d.phase === 'hover') {
        knight.run = true;
        const f = front();
        moveTo(f.x, f.y, 2.6);
        if (Math.hypot(knight.x - f.x, knight.y - f.y) < 6) { d.phase = 'flee'; d.face = -d.face; }
      } else if (d.phase === 'flee') {
        // chase it to the wall, the lance's tip at its tail, never past the wall
        knight.run = true;
        const tx = d.face > 0 ? Math.min(d.x - LANCE, m.aw - m.wall - LANCE) : Math.max(d.x + DW + LANCE, m.wall + 2 + LANCE);
        moveTo(tx, knight.y, 1.6);
      } else {
        // keep watch at the post, facing the dragon
        knight.run = !moveTo(home.x, home.y, 1);
        if (!knight.run) knight.dir = d.x + DW / 2 > knight.x ? 1 : -1;
      }
    },
    draw(ctx, frame) {
      ctx.imageSmoothingEnabled = false;
      const d = dragon;
      const charging = d && (d.phase === 'hover' || d.phase === 'flee');
      const K = knightFrames();
      const kf = knight.dir > 0 ? 1 : 0;
      const look = charging ? K.looks.charge[kf][frame % 4] : knight.run ? K.looks.trot[kf][Math.floor(frame / 2) % 4] : K.looks.stand[kf][0];
      const drawKnight = () => {
        hoofShadow(ctx, knight.x, knight.y, 11);
        const [x, y] = partyAt(ctx, knight.x - K.foot[kf].x, knight.y - K.foot[kf].y, K.w, K.h);
        ctx.drawImage(look, x, y);
        if (knight.alarm && frame % 6 < 4) { bang = bang || BANG(); draw(ctx, x + K.bang[kf].x, y + K.bang[kf].y, bang, { y: '#ffd43b' }); }
      };
      const drawDragon = () => {
        const F = dragonFrames();
        const df = d.face > 0 ? 1 : 0;
        // the wings: up, halfway, down, halfway (slower while it breathes fire); the body rises a
        // pixel on the down stroke
        const beat = d.phase === 'fire' ? [0, 0, 1, 2, 2, 1][frame % 6] : [0, 1, 2, 1][frame % 4];
        const roar = d.phase === 'fire' && d.breath > 1 && d.breath < BREATH + 3;
        const [x, y] = partyAt(ctx, d.x, d.y - (beat === 2 ? 1 : 0), F.w, F.h);
        ctx.drawImage((roar ? F.roar : F.fly)[df][beat], x, y);
        eyeAt = { x, y, px: F.eye[df][roar ? 1 : 0] };
      };
      // the one standing further down the map is in front
      eyeAt = null;
      if (d && knight.y < d.y + dragonGeo().feet) { drawKnight(); drawDragon(); } else { if (d) drawDragon(); drawKnight(); }
      fire(ctx, false);
    },
    // what gives its own light by night, drawn over the night's colors (maplife.js): the fire and the dragon's eye
    glow(ctx) {
      fire(ctx, true);
      // its eye stays lit: a steady warm yellow, no halo
      if (eyeAt) for (const [x, y, c] of eyeAt.px) { ctx.fillStyle = c; ctx.fillRect(eyeAt.x + x, eyeAt.y + y, 1, 1); }
    },
    /** For previews and tests: the dragon comes now. */
    hurry() { if (!dragon) next = 0; },
    /** Who is about (for tests): the knight (x the middle of his horse, y the ground under it) and the dragon (its box). */
    about: () => {
      const F = dragonGeo(); const K = knightGeo();
      return {
        knight: { x: knight.x, y: knight.y, dir: knight.dir, run: knight.run, alarm: Boolean(knight.alarm), home: { ...home }, w: K.w, h: K.h },
        dragon: dragon ? { x: dragon.x, y: dragon.y, w: F.w, h: F.h, face: dragon.face, phase: dragon.phase, mouth: mouth(dragon) } : null,
        flames: flames.filter((f) => !f.smoke).length,
      };
    },
  };
}
