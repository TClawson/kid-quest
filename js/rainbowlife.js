// Rainbow Land's moving things (maplife.js runs them): a unicorn wanders about, gallops off in a
// trail of sparkles when it is poked, and little hearts and stars puff out of the chimneys.
//
// The unicorn is the Wild West's horse (westart.js horseBuf) in a white coat with a golden horn,
// golden hooves and a long mane and tail in the colors of the rainbow, which shift down the hair
// as it goes. It walks (four beats, one hoof up at a time, poses of its own built from the rig's
// legs), gallops (the rig's gallop) and stands. Pictures are made once and kept on small canvases.

import { mix, lostCanvas } from './pixelkit.js';
import { horseBuf, horseEdge, horsePose, HORSE } from './westart.js';
import { draw, partyAt } from './maplife.js';
import { roomy, toCanvas, bounds, hoofShadow } from './castlelife.js';

const FPS = 12.5;
const rand = (a, b) => a + Math.random() * (b - a);

/** The rainbow the mane and tail are in, and the sparkles; it moves down the hair five steps a cycle. */
export const MANES = ['#f783ac', '#b197fc', '#74c0fc', '#8ce99a', '#ffd43b'];

const UNI = { A: '#ffffff', B: '#f5f0fd', C: '#ddd2f3', D: '#b4a4dd', M: '#c9b8ff', N: '#efe8ff', U: '#f7b6cf', low: ['#eee8fa', '#d2c6ec', '#ab9bd3'], hoof: ['#f2c14e', '#b8862a'], edge: ['#a896d2', '#7c6aae'] };
const HORN = ['#b8862a', '#e8b33a', '#ffd84d', '#fff4b8'];
const INK = '#1b1430';

// ---------- a walk: four beats, one hoof off the ground at a time ----------
// Each leg in four places: lifted and swinging forward, then planted ahead, under, and behind as
// the body goes over it. Joints [x, y, width] down to the fetlock, then the hoof [x, y, w, h], as
// in the rig (westart.js H_POSES).
const LEG = {
  nh: [
    [[[11.5, 15, 5], [11, 18, 4], [10, 21, 3], [10.5, 22, 2], [12, 26, 2]], [11, 27, 3, 1]],
    [[[11.5, 15, 5], [12, 18, 4], [12.5, 21, 3], [13, 22, 2], [13.5, 27, 2]], [12.5, 28, 3, 1]],
    [[[11.5, 15, 5], [11, 18, 4], [10.5, 21, 3], [11, 22, 2], [11, 27, 2]], [10, 28, 3, 1]],
    [[[11.5, 15, 5], [10.5, 18, 4], [9.5, 21, 3], [9, 22, 2], [8.5, 27, 2]], [7.5, 28, 3, 1]],
  ],
  fh: [
    [[[13, 16, 4], [12, 21, 3], [11.5, 22, 2], [13, 26, 2]], [12, 27, 3, 1]],
    [[[13, 16, 4], [13.5, 21, 3], [14, 22, 2], [14.5, 27, 2]], [13.5, 28, 3, 1]],
    [[[13, 16, 4], [12, 21, 3], [12, 22, 2], [12, 27, 2]], [11, 28, 3, 1]],
    [[[13, 16, 4], [11, 21, 3], [10.5, 22, 2], [9.5, 27, 2]], [8.5, 28, 3, 1]],
  ],
  nf: [
    [[[21.5, 16, 3], [23, 20.5, 3], [23.5, 21.5, 2], [23, 26, 2]], [22, 27, 3, 1]],
    [[[21.5, 16, 3], [22.5, 21, 3], [22.5, 22, 2], [23, 27, 2]], [22, 28, 3, 1]],
    [[[21.5, 16, 3], [21.5, 21, 3], [21, 22, 2], [21, 27, 2]], [20, 28, 3, 1]],
    [[[21.5, 16, 3], [21, 21, 3], [20, 22, 2], [19, 27, 2]], [18, 28, 3, 1]],
  ],
  ff: [
    [[[22.5, 16, 3], [24, 21, 2], [24, 26, 2]], [23, 27, 3, 1]],
    [[[22.5, 16, 3], [23.5, 22, 2], [24, 27, 2]], [23, 28, 3, 1]],
    [[[22.5, 16, 3], [22, 22, 2], [22, 27, 2]], [21, 28, 3, 1]],
    [[[22.5, 16, 3], [21.5, 22, 2], [20.5, 27, 2]], [19.5, 28, 3, 1]],
  ],
};
// the order the legs step in: near hind, near fore, far hind, far fore
const STEP = { nh: 0, nf: 1, fh: 2, ff: 3 };
// a unicorn's tail: longer and fuller than a horse's, hanging in a curl, or streaming out behind
// at a gallop (rows of [y, x, letters] as in the rig; M the hair, N its paler outside)
const TAIL = {
  hang: [[12, 8, 'MM'], [13, 7, 'NMM'], [14, 6, 'NMMM'], [15, 5, 'NMMMM'], [16, 4, 'NMMMM'], [17, 4, 'NMMMM'], [18, 3, 'NMMMM'], [19, 3, 'NMMMM'], [20, 3, 'NMMMM'], [21, 3, 'NMMM'], [22, 4, 'NMMM'], [23, 4, 'NMMMM'], [24, 5, 'NMMMM'], [25, 7, 'NMM'], [26, 9, 'M']],
  sway: [[12, 8, 'MM'], [13, 7, 'NMM'], [14, 5, 'NMMMM'], [15, 4, 'NMMMM'], [16, 3, 'NMMMM'], [17, 3, 'NMMMM'], [18, 3, 'NMMM'], [19, 3, 'NMMM'], [20, 3, 'NMMMM'], [21, 4, 'NMMMM'], [22, 5, 'NMMMM'], [23, 6, 'NMMM'], [24, 6, 'NMMM'], [25, 7, 'NM'], [26, 8, 'M']],
  fly: [[9, -1, 'NN'], [10, -3, 'NNMMMN'], [11, -2, 'NMMMMMMMMM'], [12, 0, 'NMMMMMMMM'], [13, -1, 'NMMMMMMM'], [14, 1, 'NMMMMM'], [15, 0, 'NMM']],
};
const walkPose = (k) => {
  const p = { neck: 'up', tail: k % 2 ? TAIL.sway : TAIL.hang };
  for (const leg of Object.keys(LEG)) p[leg] = LEG[leg][(k - STEP[leg] + 4) % 4];
  return p;
};

// ---------- the unicorn's own touches ----------

/** The horn on its forehead, from the root up and forward: [x, y, shade 0..3] for the head up (stand, walk) and stretched out (gallop). */
const HORNS = {
  up: [[29, 2, 1], [30, 2, 2], [30, 1, 0], [31, 1, 2], [31, 0, 1], [32, 0, 3], [32, -1, 2], [33, -2, 3]],
  run: [[32, 5, 1], [33, 5, 2], [33, 4, 0], [34, 4, 2], [34, 3, 1], [35, 3, 3], [36, 2, 2], [37, 1, 3]],
};

// the forelock with the head up and stretched out, and the gallop's tufts (from the poll, mid-neck
// and the withers, streaming back and a little up): each [root, ...[x, y, tip]], the root a pixel
// of the crest whose band it takes
const FORELOCK = { up: [[28, 1], [28, 1, 0], [28, 2, 0], [28, 3, 1]], run: [[30, 5], [30, 5, 0], [31, 5, 0], [31, 6, 1]] };
const TUFTS = [
  [[25, 5], [25, 4, 0], [24, 4, 0], [23, 4, 0], [22, 4, 0], [21, 4, 0], [20, 3, 0], [19, 3, 0], [18, 3, 0], [17, 3, 1]],
  [[21, 6], [20, 6, 0], [19, 6, 0], [18, 6, 0], [17, 6, 0], [16, 5, 0], [15, 5, 0], [14, 5, 0], [13, 5, 1]],
  [[19, 8], [18, 8, 0], [17, 8, 0], [16, 8, 0], [15, 8, 0], [14, 8, 0], [13, 7, 0], [12, 7, 0], [11, 7, 1]],
];

/** Paints the unicorn into a buffer: pose a rig pose name or a walk pose; phase moves the rainbow down the hair. */
function unicornBuf(pose, phase) {
  const P = typeof pose === 'object' ? pose : horsePose(pose);
  const b = roomy(horseBuf(UNI, P, true), 8);
  const dy = P.dy || 0;
  const neck = P.neck;
  // the horn: gold, a spiral of light and shade up it
  for (const [x, y, k] of HORNS[neck === 'run' ? 'run' : 'up']) b.set(x, y + dy, HORN[k], 'horn');
  // a fuller mane: locks falling over the near side of the neck, their ends in a wavy edge and a
  // step paler (further down the neck when it stands or walks; short at the poll, by the eye)
  const run = neck === 'run';
  const byRow = new Map();
  b.each((x, y) => { if (b.tag(x, y) === 'mane' && x >= 15) { const r = byRow.get(y) || [x, x]; byRow.set(y, [Math.min(r[0], x), Math.max(r[1], x)]); } });
  for (const [y, [, x1]] of byRow) {
    const wave = y % 3 === 0 ? 2 : y % 3 === 1 ? 1 : 0;
    const n = run ? (y % 2 ? 1 : 0) : y - dy >= 5 ? wave + 2 : wave;
    for (let i = 1; i <= n; i += 1) {
      if (b.tag(x1 + i, y) !== 'coat' || b.tag(x1 + i + 1, y) !== 'coat') break;
      if (!run && y - dy < 5 && x1 + i > 26) break; // a pixel of coat between it and the forelock
      b.set(x1 + i, y, i === n && n >= 2 ? UNI.N : UNI.M, 'mane');
    }
  }
  // a forelock between the ear and the horn, falling onto the forehead (clear of the eye), and at a
  // gallop three tufts streaming back off the crest: each one color, the band it grows from, its
  // tip a step paler
  const rootOf = new Map();
  const locks = run ? [FORELOCK.run, ...TUFTS] : [FORELOCK.up];
  for (const [root, ...px] of locks) {
    for (const [x, y, tip] of px) {
      if (b.get(x, y + dy) && b.tag(x, y + dy) !== 'coat') continue;
      b.set(x, y + dy, tip ? UNI.N : UNI.M, 'mane');
      rootOf.set(`${x},${y + dy}`, [root[0], root[1] + dy]);
    }
  }
  // the rainbow: bands across the hair, two pixels deep, running from the head down the neck and
  // from the root of the tail to its tip; the band nearer the outside a step paler
  b.map((c, tag, x0, y0) => {
    if (tag !== 'mane') return c;
    const [x, y] = rootOf.get(`${x0},${y0}`) || [x0, y0];
    const tail = x < 11;
    const k = tail ? Math.floor((y - dy + (8 - x) * 0.6) / 2) : Math.floor((y - dy - x * 0.5 + 40) / 2);
    const col = MANES[(((k + phase) % 5) + 5) % 5];
    return c === UNI.N ? mix(col, '#ffffff', 0.45) : col;
  });
  return b;
}

/** The unicorn's outline: the horse's, with the mane's edge a dark shade of each band's own color, the horn's a deep gold. */
function outline(b) {
  const edge = horseEdge(UNI);
  const marks = [];
  b.each((x, y) => {
    if (b.get(x, y)) return;
    let side; let at;
    if (b.get(x, y - 1)) { side = 'bottom'; at = [x, y - 1]; } else if (b.get(x - 1, y)) { side = 'right'; at = [x - 1, y]; } else if (b.get(x, y + 1)) { side = 'top'; at = [x, y + 1]; } else if (b.get(x + 1, y)) { side = 'left'; at = [x + 1, y]; } else return;
    const tag = b.tag(...at);
    let c;
    if (tag === 'mane') c = mix(b.get(...at), INK, side === 'bottom' || side === 'right' ? 0.55 : 0.42);
    else if (tag === 'horn') c = '#8a5a14';
    else c = edge(tag, side);
    marks.push([x, y, c]);
  });
  for (const [x, y, c] of marks) b.set(x, y, c, 'edge');
}


/** The unicorn's looks: standing, four beats of a walk, four of a gallop. */
export const UNICORN_LOOKS = {
  stand: [{ ...horsePose('stand'), tail: TAIL.hang }],
  walk: [0, 1, 2, 3].map(walkPose),
  gallop: [1, 2, 3, 4].map((i) => ({ ...horsePose(`gallop${i}`), tail: TAIL.fly })),
};
let geo = null;
/**
 * The unicorn's drawings and their measures, worked out once without any canvas: w x h (all one
 * size), foot: where the ground under the middle of the horse is in the picture facing left (0)
 * and right (1).
 */
export function unicornGeo() {
  if (geo) return geo;
  const made = {}; const all = [];
  for (const [name, list] of Object.entries(UNICORN_LOOKS)) {
    made[name] = list.map((pose) => [0, 1, 2, 3, 4].map((phase) => { const b = unicornBuf(pose, phase); outline(b); all.push(b); return b; }));
  }
  const box = bounds(all);
  const mid = 17.5 - box.x0; const ground = HORSE.ground + 1 - box.y0;
  geo = { made, box, w: box.w, h: box.h, foot: [{ x: box.w - mid, y: ground }, { x: mid, y: ground }] };
  return geo;
}
let kept = null;
/** The unicorn's pictures: looks[name][facing][i][phase] (facing 0 left, 1 right; phase 0..4 of the rainbow), with unicornGeo's measures. */
export function unicornFrames() {
  if (kept && !lostCanvas(kept.looks.stand[0][0][0])) return kept;
  const G = unicornGeo(); const { box } = G;
  const looks = {};
  for (const [name, list] of Object.entries(G.made)) looks[name] = [0, 1].map((facing) => list.map((phases) => phases.map((b) => toCanvas(b, -box.x0, -box.y0, box.w, box.h, !facing))));
  kept = { looks, w: G.w, h: G.h, foot: G.foot };
  return kept;
}

// ---------- the life ----------

// Little hearts and stars that puff out of Rainbow Land's chimneys: e is a soft edge, h/y the fill, H/Y a shine.
const PUFF_HEART = ['.ee.ee.', 'eHhehhe', 'ehhhhhe', '.ehhhe.', '..ehe..', '...e...'];
const PUFF_STAR = ['...e...', '..eYe..', 'eeeyeee', 'eyyyyye', '.eyyye.', '.eyeye.', '.e...e.'];
const PUFF_TINY = ['.h.', 'hHh', '.h.'];
const PUFF_PALS = [
  { e: '#e64980', h: '#ff8fb8', H: '#fff0f6' },
  { e: '#9c6ade', h: '#d0b4ff', H: '#f8f0ff' },
  { e: '#e8890c', y: '#ffe066', Y: '#fffbe6' },
];
// Where the old letter unicorn stood: its box was 24 x 23 with its hooves on its last row, so the
// middle of the horse is 12 in from (x, y) and the ground 22 down from it.
const MID = 12;
const GROUND = 22;
// the middle of its body, over the ground
const BODY = 15;

/**
 * A unicorn wanders about; poke it and it gallops off for a couple of seconds. In a village that
 * names its chimneys (m.chimneys), little hearts and stars puff up out of them now and then.
 */
export function unicornLife(m) {
  const start = m.openSpot({ top: 40, bottom: Math.min(m.ah - 20, 140) }) || { x: m.aw / 2, y: 60 };
  // x, y: where the old letter unicorn's box was (its paths are the same); it is drawn standing
  // on the ground at (x + MID, y + GROUND)
  const u = { x: start.x, y: start.y, tx: start.x, ty: start.y, dir: 1, run: 0, rest: 20 };
  const trail = [];
  const puffs = [];
  const chimneys = (m.chimneys || []).map(([x, y], i) => ({ x, y, next: Math.round(FPS * (0.6 + i * 0.9)), n: i }));
  const pick = (view) => m.openSpot(view) || { x: u.x, y: u.y };
  /** The box it is drawn in now. */
  const box = () => { const G = unicornGeo(); const f = G.foot[u.dir > 0 ? 1 : 0]; const x = u.x + MID - f.x; const y = u.y + GROUND - f.y; return { x, y, w: G.w, h: G.h }; };
  // the sparkle trail: a little cross while it is new, then a dot
  const sparkle = (ctx) => {
    for (const p of trail) {
      ctx.fillStyle = p.c;
      if (p.life > 8) { ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 1); ctx.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); } else ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
  };
  return {
    where: () => ({ x: u.x + MID, y: u.y + GROUND - BODY }),
    poke(x, y) {
      const b = box();
      if (x < b.x - 4 || x > b.x + b.w + 4 || y < b.y - 4 || y > b.y + b.h + 4) return false;
      u.run = Math.round(FPS * 2.5);
      const dir = Math.random() < 0.5 ? -1 : 1;
      // off it goes, but not so far that it would poke past the wall
      const G = unicornGeo(); const reach = Math.max(G.foot[1].x, G.w - G.foot[1].x);
      u.tx = Math.max(m.wall + 4 + reach - MID, Math.min(m.aw - m.wall - 6 - reach - MID, u.x + dir * 80));
      // ...nor up past the top of the map (its horn stands taller than the old unicorn did)
      u.ty = Math.max(G.foot[1].y - GROUND, u.y + rand(-20, 20));
      return true;
    },
    step(t, view) {
      const speed = u.run > 0 ? 3 : 0.5;
      if (u.run > 0) {
        u.run -= 1;
        // sparkles stream from behind it, at the height of its tail
        const b = box();
        for (let i = 0; i < 2; i += 1) trail.push({ x: u.dir > 0 ? b.x + 1 : b.x + b.w - 1, y: u.y + GROUND - BODY + rand(-3, 3), life: 12, c: MANES[(trail.length + i) % MANES.length] });
      }
      const dx = u.tx - u.x;
      const dy = u.ty - u.y;
      const d = Math.hypot(dx, dy);
      if (d < speed) {
        if (u.run > 0) { const p = pick(view); u.tx = p.x; u.ty = p.y; }
        else if (u.rest > 0) u.rest -= 1;
        else { const p = pick(view); u.tx = p.x; u.ty = p.y; u.rest = Math.floor(rand(15, 60)); }
      } else {
        u.x += (dx / d) * speed;
        u.y += (dy / d) * speed;
        if (Math.abs(dx) > 0.5) u.dir = dx > 0 ? 1 : -1;
      }
      for (const p of trail) { p.life -= 1; p.y += 0.2; }
      while (trail.length && trail[0].life <= 0) trail.shift();
      // a heart or a star puffs up out of a chimney, sways as it rises, and pops
      for (const c of chimneys) {
        c.next -= 1;
        if (c.next > 0) continue;
        c.n += 1;
        const star = c.n % 3 === 2;
        puffs.push({ x: c.x - 3, y: c.y - 7, t: 0, max: Math.round(FPS * rand(2.4, 3.2)), star, pal: PUFF_PALS[star ? 2 : c.n % 2], sway: rand(0, 6) });
        c.next = Math.round(FPS * rand(1.6, 3));
      }
      for (const p of puffs) { p.t += 1; p.y -= 0.7; }
      while (puffs.length && puffs[0].t >= puffs[0].max) puffs.shift();
    },
    draw(ctx, frame) {
      for (const p of puffs) {
        const x = p.x + Math.round(Math.sin((p.t + p.sway) / 5) * 2);
        const left = p.max - p.t;
        if (left <= 2) { ctx.fillStyle = p.pal.H || p.pal.Y; ctx.fillRect(Math.round(x) + 3, Math.round(p.y) + 3, 1, 1); continue; }
        if (p.t < 5 || left < 7) { draw(ctx, x + 2, p.y + 2, PUFF_TINY, { h: p.pal.h || p.pal.y, H: p.pal.H || p.pal.Y }); continue; }
        draw(ctx, x, p.y, p.star ? PUFF_STAR : PUFF_HEART, p.pal);
      }
      sparkle(ctx);
      const moving = Math.hypot(u.tx - u.x, u.ty - u.y) > 1;
      const fast = u.run > 0;
      const U = unicornFrames();
      const f = u.dir > 0 ? 1 : 0;
      // the rainbow runs down its mane and tail, a step every three frames
      const phase = (5 - (Math.floor(frame / 3) % 5)) % 5;
      const look = !moving ? U.looks.stand[f][0] : fast ? U.looks.gallop[f][frame % 4] : U.looks.walk[f][Math.floor(frame / 4) % 4];
      const b = box();
      hoofShadow(ctx, u.x + MID, u.y + GROUND, 10);
      const [x, y] = partyAt(ctx, b.x, b.y, b.w, b.h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(look[phase], x, y);
    },
    // what gives its own light by night, drawn over the night's colors (maplife.js): the sparkles
    glow(ctx) { sparkle(ctx); },
    /** Who is about (for tests): the unicorn's box, where it stands (x the middle, y the ground), and how it goes. */
    about: () => { const b = box(); return { unicorn: { ...b, foot: { x: u.x + MID, y: u.y + GROUND }, dir: u.dir, run: u.run, moving: Math.hypot(u.tx - u.x, u.ty - u.y) > 1 }, sparkles: trail.length, puffs: puffs.length }; },
  };
}
