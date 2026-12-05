// Volcano Island's moving things (maplife.js runs them): the villagers in tiki masks dance and
// stroll about, and every so often the volcano erupts: the crater flares, smoke billows up, lava
// flies, and the tiki folk run about in a panic, "!!" over their heads, until it calms down.
//
// Painted like the other creatures (spacelife.js has the shared helpers), lit from the upper left:
// each villager wears a carved wooden mask in its own colors (heavy brows, big eyes, a toothy grin
// that drops into an "O" of fright when the volcano blows) under a crown of feathers, over a
// grass skirt. The smoke is soft billows in warm greys, darker while it is young, that rise,
// spread and thin away; the lava blobs and sparks are glowing, a hot core, cooling as they fall,
// with a short trail behind them. The lava, the sparks and the crater's glow stay lit at night.

import { Buf, lostCanvas } from './pixelkit.js';
import { toCanvas, bounds } from './castlelife.js';
import { partyAt } from './maplife.js';
import { rows, edgeBy, billow } from './spacelife.js';

const FPS = 12.5;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- the tiki folk ----------

// the four masks, dark to light
export const MASKS = [
  ['#5a2208', '#983a0c', '#d6480f', '#f27a34', '#ffb07a'],
  ['#683a04', '#ae6806', '#f29c00', '#ffc44a', '#ffe8a2'],
  ['#4e0c12', '#8a1a20', '#c82c2c', '#ea5c4c', '#ff9c8c'],
  ['#684a1e', '#a67a34', '#e6c068', '#f6dc9a', '#fff4d6'],
];
const SKIN = ['#3e2214', '#6a4028', '#8a5a3c', '#b07a52', '#d6a47c'];
const GRASS = ['#2e5010', '#548a18', '#8ccc2a', '#c4ee78'];
const FEATHER = { g: ['#40c057', '#237032'], y: ['#ffd43b', '#c98a00'], r: ['#ff6b6b', '#b8262a'] };

// A villager facing right (9 x 18 before its outline). Feathers g y r; the mask H L M m n (light
// to dark), W P its eyes, T teeth, O the dark of the mouth; skin B b d; the grass skirt S s k.
const CROWN = ['.g..y..r.', '.gg.y.rr.', '..gyyyr..'];
const CROWN_UP = ['B.g.y.r.d', 'Bgg.y.rrd', 'b.gyyyr.d']; // ...with the hands up beside it
const FACE = {
  calm: ['.HLLLLMm.', '.LnnMnnm.', '.LWPMWPm.', '.LMMLMMm.', '.OTTTTTO.', '.MOTTTOm.', '..mmmmm..'],
  // eyes wide, an "O" of fright
  fright: ['.HLLLLMm.', '.LWWMWWm.', '.LWPMPWm.', '.LMMLMMm.', '.LMOOOMm.', '.MMOOOMm.', '..mmmmm..'],
};
const BODY = {
  dance0: ['b..bbd...', '.bBbbdd..', '..Bbbd.d.'],
  dance1: ['...bbd..d', '..Bbbddd.', '.bBbbd...'],
  walk: ['...bbd...', '..Bbbdd..', '.bBbbd.d.'],
  up: ['.b.bbd.d.', '..Bbbd...', '..bbbd...'],
};
const SKIRT = ['..SSssk..', '.SSsSsks.', '.S.s.s.k.'];
const LEGS = { stand: ['..Bb.bd..', '..bb.dd..'], walk0: ['.Bb...bd.', '.bb...dd.'], walk1: ['...Bbd...', '...bdd...'], run0: ['.Bb...bd.', 'bb.....dd'], run1: ['..Bbbd...', '..bb.dd..'] };
// head and arms, body, legs for each look
const LOOKS = {
  dance0: ['calm', CROWN, 'dance0', 'stand'],
  dance1: ['calm', CROWN, 'dance1', 'stand'],
  walk0: ['calm', CROWN, 'walk', 'walk0'],
  walk1: ['calm', CROWN, 'walk', 'walk1'],
  run0: ['fright', CROWN_UP, 'up', 'run0'],
  run1: ['fright', CROWN_UP, 'up', 'run1'],
};
export const TIKI_LOOKS = Object.keys(LOOKS);

function tikiBuf(look, M) {
  const [face, crown, body, legs] = LOOKS[look];
  const b = new Buf(9, 18, 2);
  const pal = {
    g: [FEATHER.g[0], 'fg'], y: [FEATHER.y[0], 'fy'], r: [FEATHER.r[0], 'fr'],
    H: [M[4], 'mask'], L: [M[3], 'mask'], M: [M[2], 'mask'], m: [M[1], 'mask'], n: [M[0], 'mask'],
    W: ['#fffbf0', 'mask'], P: ['#2a1410', 'mask'], T: ['#fff3c8', 'mask'], O: ['#3a1408', 'mask'],
    B: [SKIN[3], 'skin'], b: [SKIN[2], 'skin'], d: [SKIN[1], 'skin'],
    S: [GRASS[3], 'grass'], s: [GRASS[2], 'grass'], k: [GRASS[1], 'grass'],
  };
  rows(b, 0, 0, crown, pal);
  rows(b, 0, 3, FACE[face], pal);
  // arms up: up beside the mask from the shoulders
  if (body === 'up') for (let y = 3; y <= 9; y += 1) { b.set(y === 9 ? 1 : 0, y, SKIN[3], 'skin'); b.set(y === 9 ? 7 : 8, y, SKIN[1], 'skin'); }
  rows(b, 0, 10, BODY[body], pal);
  rows(b, 0, 13, SKIRT, pal);
  rows(b, 0, 16, LEGS[legs], pal);
  b.outline(edgeBy({ fg: [FEATHER.g[1], FEATHER.g[1]], fy: [FEATHER.y[1], FEATHER.y[1]], fr: [FEATHER.r[1], FEATHER.r[1]], mask: [M[0], M[0]], skin: [SKIN[0], SKIN[0]], grass: [GRASS[0], GRASS[0]] }, 'skin'));
  return b;
}
// "!!": yellow, a step darker below, outlined in a deep orange
const BANG = ['y.y', 'y.y', 'Y.Y', '...', 'y.y'];
function bangBuf() {
  const b = new Buf(3, 5, 2);
  rows(b, 0, 0, BANG, { y: ['#ffe066', 'b'], Y: ['#f5a000', 'b'] });
  b.outline(edgeBy({ b: ['#9a4a0e', '#6a2c08'] }, 'b'));
  return b;
}

let geoKept = null;
/** The villagers' drawings, bufs[mask][look], all one size, and their measures (no canvas needed). */
export function tikiGeo() {
  if (geoKept) return geoKept;
  const bufs = MASKS.map((M) => Object.fromEntries(TIKI_LOOKS.map((look) => [look, tikiBuf(look, M)])));
  const box = bounds(bufs.flatMap((k) => Object.values(k)));
  const bb = bangBuf(); const bbox = bounds([bb]);
  geoKept = { bufs, box, w: box.w, h: box.h, mid: 4 - box.x0, bb, bbox };
  return geoKept;
}
let kept = null;
function pictures() {
  if (kept && !lostCanvas(kept.bang)) return kept;
  const G = tikiGeo();
  kept = {
    tikis: G.bufs.map((k) => Object.fromEntries(TIKI_LOOKS.map((look) => [look, [0, 1].map((f) => toCanvas(k[look], -G.box.x0, -G.box.y0, G.w, G.h, !f))]))),
    bang: toCanvas(G.bb, -G.bbox.x0, -G.bbox.y0, G.bbox.w, G.bbox.h),
  };
  return kept;
}

// ---------- smoke, lava, the crater's glow ----------

// warm greys of ash and smoke, dark to light
const SMOKE = ['#3a3236', '#52484c', '#6c6265', '#8a8083', '#a9a1a2', '#c9c3c2', '#e6e1df'];
// lava as it cools: a blob's core, body and rim, and its trail, from just out of the crater (0) to nearly set (3)
const LAVA = [
  ['#fffbe6', '#ffe066', '#ffa94d', ['#ff922b', '#f0582a']],
  ['#ffe066', '#ffa94d', '#f06a2a', ['#e8492a', '#b8262a']],
  ['#ffa94d', '#f06a2a', '#c9302a', ['#a8222a', '#6e1a22']],
  ['#f07a2a', '#c9302a', '#8a1e24', ['#6e1a22', '#4a1418']],
];
const BLOB4 = ['.BR.', 'BCBR', 'BBRD', '.RD.'];
const BLOB2 = ['CB', 'BR'];
const stageOf = (b) => (b.vy < 0 ? 0 : b.vy < 1.6 ? 1 : b.vy < 3.2 ? 2 : 3);
function lava(ctx, blobs) {
  for (const b of blobs) {
    if (b.delay > 0) continue;
    const [core, body, rim, trail] = LAVA[stageOf(b)];
    // the trail: where it was the last steps, cooler the further back
    (b.tr || []).forEach(([x, y], i, all) => { ctx.fillStyle = trail[Math.min(1, all.length - 1 - i)]; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); });
    const x = Math.round(b.x); const y = Math.round(b.y);
    // a round blob as big as the old square one, lit from the upper left, its shadow side cooling
    const g = b.big ? BLOB4 : BLOB2;
    const ink = { C: core, B: body, R: rim, D: trail[0] };
    for (let j = 0; j < g.length; j += 1) for (let i = 0; i < g[j].length; i += 1) {
      const c = ink[g[j][i]];
      if (c) { ctx.fillStyle = c; ctx.fillRect(x - 1 + i, y - 1 + j, 1, 1); }
    }
  }
}
/** The crater flaring: its lava pool white hot, and (soft) a glow over it. k 0..1 how hot. */
function crater(ctx, c, k, frame, soft) {
  if (k <= 0) return;
  const w = 6.6;
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -7; dx <= 7; dx += 1) {
    const e = (dx / w) ** 2 + (dy / 1.5) ** 2;
    if (e > 1) continue;
    const f = e + (((dx + frame) % 3) === 0 ? 0.18 : 0) - k * 0.25;
    ctx.fillStyle = f < 0.2 ? '#fffbe6' : f < 0.45 ? '#ffe066' : f < 0.75 ? '#ffa94d' : '#ff6b1a';
    ctx.fillRect(c.x + dx, c.y + dy - 1, 1, 1);
  }
  if (!soft) return;
  for (let j = 1; j <= 12; j += 1) {
    const hw = 7 - j * 0.3; const a = Math.round(k * 0.3 * (1 - j / 13) * 16) / 16;
    if (a <= 0) continue;
    for (let dx = -Math.floor(hw); dx <= Math.floor(hw); dx += 1) {
      const e = Math.abs(dx) / (hw + 0.5);
      const aa = Math.round(a * (1 - e * e) * 16) / 16;
      if (aa <= 0) continue;
      ctx.fillStyle = `rgba(255,${150 + Math.round(60 * (1 - j / 12))},60,${aa})`;
      ctx.fillRect(c.x + dx, c.y - 2 - j, 1, 1);
    }
  }
}

// ---------- the life ----------

// Where the old letter villagers stood: 10 x 19 from (x, y), the middle 5 in, the feet on the last row.
const OLD_MID = 5;
const OLD_H = 19;

/** The volcano rumbles and erupts every so often, and the villagers in tiki masks run about in a panic. */
export function volcanoLife(m) {
  const cr = { x: m.goal.x, y: m.goal.y - 26 };
  const blobs = [];
  const smoke = [];
  let next = 2500;
  let glow = 0;
  let panic = 0;
  const tikis = [];
  // most of the village lives near the volcano, a few further up the map
  const n = Math.max(5, Math.floor(m.ah / 70));
  // a village says where its tiki folk live (m.tikiHomes); the map finds spots
  if (m.tikiHomes) m.tikiHomes.forEach(([x, y], i) => tikis.push({ x, y, home: { x, y }, tx: x, ty: y, dir: i % 2 ? 1 : -1, mask: i % MASKS.length, hop: i * 3 }));
  for (let i = 0; i < (m.tikiHomes ? 0 : n); i += 1) {
    const near = i < 4;
    const band = near ? { top: Math.max(20, cr.y - 90), bottom: Math.min(m.ah - 24, cr.y + 40) } : { top: ((i - 4) * cr.y) / (n - 4) + 10, bottom: ((i - 3) * cr.y) / (n - 4) - 30 };
    const spot = m.openSpot(band);
    if (spot) tikis.push({ ...spot, home: { ...spot }, tx: spot.x, ty: spot.y, dir: i % 2 ? 1 : -1, mask: i % MASKS.length, hop: i * 3 });
  }
  const wander = (k, far) => {
    // a village says where they may not run (m.canStand: not into the lava or a house)
    for (let tries = 0; tries < 8; tries += 1) {
      k.tx = Math.max(m.wall + 4, Math.min(m.aw - m.wall - 14, k.home.x + rand(-far, far)));
      k.ty = Math.max(20, Math.min(m.ah - 24, k.home.y + rand(-far / 2, far / 2)));
      if (!m.canStand) return;
      let ok = true;
      for (let f = 0.25; f <= 1 && ok; f += 0.25) ok = m.canStand(k.x + (k.tx - k.x) * f + 5, k.y + (k.ty - k.y) * f + 12);
      if (ok) return;
    }
    k.tx = k.x; k.ty = k.y; // nowhere safe to run: stay put
  };
  const stepTikis = () => {
    if (panic > 0) panic -= 1;
    for (const k of tikis) {
      const speed = panic > 0 ? 2.2 : 0.35;
      const dx = k.tx - k.x;
      const dy = k.ty - k.y;
      const d = Math.hypot(dx, dy);
      if (d < speed + 0.5) {
        if (panic > 0) wander(k, 40);
        else if (Math.random() < 0.02) wander(k, 12);
      } else {
        k.x += (dx / d) * speed;
        k.y += (dy / d) * speed;
        if (Math.abs(dx) > 0.5) k.dir = dx > 0 ? 1 : -1;
      }
      k.moving = d >= speed + 0.5;
      k.hop += 1;
    }
  };
  /** Where a villager's picture goes (its middle and feet where the old one's were). */
  const boxOf = (k, lift = 0) => { const G = tikiGeo(); return { x: k.x + OLD_MID - G.mid - 0.5, y: k.y + OLD_H - G.h - lift }; };
  const drawTikis = (ctx, frame) => {
    const G = tikiGeo(); const P = pictures();
    for (const k of tikis) {
      const f = k.dir < 0 ? 0 : 1;
      let look; let lift = 0;
      if (panic > 0) { look = `run${frame % 2}`; lift = frame % 2 ? 2 : 0; } else if (k.moving) look = `walk${Math.floor(frame / 3) % 2}`;
      else { look = `dance${Math.floor(k.hop / 8) % 2}`; lift = k.hop % 8 < 2 ? 1 : 0; } // a little dance on the spot
      const b = boxOf(k, lift);
      const [x, y] = partyAt(ctx, b.x, b.y, G.w, G.h);
      ctx.drawImage(P.tikis[k.mask][look][f], x, y);
      if (panic > 0 && frame % 4 < 3) ctx.drawImage(P.bang, x + G.mid - 2, y - G.bbox.h - 1);
    }
  };
  return {
    step(t) {
      stepTikis();
      if (t > next) {
        next = t + rand(9000, 14000);
        glow = 40;
        panic = Math.round(FPS * 4.5);
        for (const k of tikis) wander(k, 40);
        for (let i = 0; i < 28; i += 1) blobs.push({ x: cr.x + rand(-4, 4), y: cr.y, vx: rand(-1.8, 1.8), vy: rand(-4.6, -2.2), delay: Math.floor(rand(0, 22)), big: Math.random() < 0.4, tr: [] });
      }
      if (glow > 0) {
        glow -= 1;
        if (glow % 3 === 0) smoke.push({ x: cr.x + rand(-3, 3), y: cr.y - 4, r: rand(2, 3), vx: rand(-0.3, 0.3), life: 0, n: smoke.length + glow });
      }
      for (const s of smoke) { s.x += s.vx; s.y -= 0.9; s.r += 0.12; s.life += 1; }
      while (smoke.length && smoke[0].life > 40) smoke.shift();
      for (const b of blobs) {
        if (b.delay > 0) { b.delay -= 1; continue; }
        b.tr.push([b.x, b.y]); if (b.tr.length > (b.big ? 3 : 2)) b.tr.shift();
        b.x += b.vx; b.y += b.vy; b.vy += 0.18;
      }
      for (let i = blobs.length - 1; i >= 0; i -= 1) if (blobs[i].y > cr.y + 50) blobs.splice(i, 1);
    },
    draw(ctx, frame) {
      ctx.imageSmoothingEnabled = false;
      drawTikis(ctx, frame);
      // the smoke: billows that rise and spread, dark while they are young, paler and thinner as they go
      for (const s of smoke) {
        const k = s.life / 40;
        const sh = SMOKE.slice(Math.min(2, Math.floor(k * 3)), Math.min(7, 5 + Math.floor(k * 3)));
        const thin = Math.max(0, (k - 0.5) * 1.7);
        const side = s.n % 2 ? 1 : -1;
        billow(ctx, s.x - side * s.r * 0.55, s.y + s.r * 0.35, s.r * 0.7, thin, sh, 0.05);
        billow(ctx, s.x + side * s.r * 0.6, s.y + s.r * 0.25, s.r * 0.62, thin, sh, 0.05);
        billow(ctx, s.x, s.y - s.r * 0.2, s.r * 0.85, thin, sh, 0.12);
      }
      crater(ctx, cr, glow / 40, frame, !m.night);
      lava(ctx, blobs);
    },
    // what gives its own light by night, drawn over the night's colors (maplife.js): the crater, the lava
    glow(ctx, frame) { crater(ctx, cr, glow / 40, frame, true); lava(ctx, blobs); },
    /** For previews and tests: the volcano blows now. */
    hurry() { next = 0; },
    /** Who is about (for tests): the villagers (x, y: the old sprite's corner; box: the picture), the eruption. */
    about: () => {
      const G = tikiGeo();
      return {
        crater: { ...cr }, panic, glow, blobs: blobs.filter((b) => b.delay <= 0).length, smoke: smoke.length,
        tikis: tikis.map((k) => ({ x: k.x, y: k.y, home: { ...k.home }, dir: k.dir, moving: Boolean(k.moving), foot: { x: k.x + OLD_MID, y: k.y + OLD_H - 1 }, ...((b) => ({ box: { x: b.x, y: b.y, w: G.w, h: G.h } }))(boxOf(k)) })),
      };
    },
  };
}
