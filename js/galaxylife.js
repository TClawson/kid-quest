// Golden Galaxy's moving thing (maplife.js runs it): now and then a golden flying saucer zips in,
// stops for a moment over the map, shines its beam down and the little golden alien in its glass
// dome flashes a peace sign; then it zooms off.
//
// Painted like the rest of the creatures (spacelife.js has the shared helpers), lit from the upper
// left: a polished gold hull with a bright rim and a row of running lights that chase round it, a
// glass dome with the alien inside, a golden hand for the peace sign with twinkles round it. The
// beam is a soft cone of light that fades toward the ground and its sides, with rings of light
// running down it. The lights, the beam and the twinkles stay lit at night.

import { Buf, lostCanvas } from './pixelkit.js';
import { toCanvas, bounds } from './castlelife.js';
import { partyAt } from './maplife.js';
import { rows, edgeBy, tagged } from './spacelife.js';

const FPS = 12.5;
const rand = (a, b) => a + Math.random() * (b - a);

// dark to light
const GOLD = ['#5a380c', '#8a5812', '#bf8216', '#e6a71c', '#fcc632', '#ffe266', '#fff6c2'];
const GLASS = ['#3e5c9a', '#6e98d0', '#a8d0f2', '#e0f2ff', '#ffffff'];
const SKIN = ['#8a5a0e', '#d49a16', '#fcc419', '#ffe27a', '#fff6c8'];
const EDGE = { gold: ['#7a4c0e', '#4a2e08'], glass: ['#3a5288', '#2a3a66'], skin: ['#8a5a0e', '#5e3c0a'], sleeve: ['#3e2a8a', '#2a1c62'], light: ['#7a4c0e', '#4a2e08'] };
// the running lights, chasing round the rim
const LIGHTS = ['#ff6b6b', '#69db7c', '#74c0fc'];

// The saucer (29 x 12 before its outline): the glass dome (h g G d) with the alien in it (A a its
// gold, W E its eyes, M its smile), the hull's top (5 6 4 3), the rim (R r, L the lights), the
// underside (2 1) and the beam's window (B b).
const SAUCER = [
  '...........hhgg..............',
  '.........hhgAAAgGG...........',
  '........hgAAAAAAaGd..........',
  '........gAWEAAWEaaGd.........',
  '.......hgAAAMMMAaaGGd........',
  '.......gGaAAAAAAaaGGd........',
  '.....66665554444443333.......',
  '..666655554444444433333322...',
  'RRLRRRLRRRLRRRLRRRLRRRLRRRLrr',
  '.2222222222222222222222222221',
  '....22221111111111111111111..',
  '.........111bBBBBb111........',
];
// the peace sign: a golden hand, two fingers up in a V, the thumb over the others, a purple cuff
const PEACE = [
  'H...H..',
  'Ha..Ha.',
  '.Ha.Ha.',
  '.HaHa..',
  'HHAAAa.',
  'tHAAAAa',
  'tAaAaAa',
  '.AAAAa.',
  '.ccccc.',
];

function saucerBuf() {
  const b = new Buf(29, 12, 2);
  rows(b, 0, 0, SAUCER, {
    h: [GLASS[4], 'glass'], g: [GLASS[3], 'glass'], G: [GLASS[2], 'glass'], d: [GLASS[1], 'glass'],
    A: [SKIN[2], 'skin'], a: [SKIN[1], 'skin'], W: ['#ffffff', 'skin'], E: ['#2a1838', 'skin'], M: ['#8a3a1a', 'skin'],
    6: [GOLD[6], 'gold'], 5: [GOLD[5], 'gold'], 4: [GOLD[4], 'gold'], 3: [GOLD[3], 'gold'], 2: [GOLD[2], 'gold'], 1: [GOLD[1], 'gold'],
    R: [GOLD[5], 'gold'], r: [GOLD[3], 'gold'], L: [GOLD[2], 'light'], B: ['#fff2b0', 'gold'], b: ['#ffd85a', 'gold'],
  });
  // the rim catches the light on the left and goes darker round to the right
  for (let x = 0; x < 29; x += 1) if (b.tag(x, 8) === 'gold') b.set(x, 8, x < 9 ? GOLD[6] : x < 20 ? GOLD[5] : GOLD[4], 'gold');
  for (let x = 14; x < 29; x += 1) if (b.tag(x, 9) === 'gold') b.set(x, 9, x < 22 ? GOLD[2] : GOLD[1], 'gold');
  b.outline(edgeBy(EDGE, 'gold'));
  return b;
}
function peaceBuf() {
  const b = new Buf(7, 9, 2);
  rows(b, 0, 0, PEACE, { H: [SKIN[3], 'skin'], A: [SKIN[2], 'skin'], a: [SKIN[1], 'skin'], t: [SKIN[3], 'skin'], c: ['#8b6cf7', 'sleeve'] });
  b.outline(edgeBy(EDGE, 'skin'));
  return b;
}

let geoKept = null;
/** The saucer's and the peace sign's drawings and measures, worked out without any canvas. */
export function saucerGeo() {
  if (geoKept) return geoKept;
  const sb = saucerBuf(); const box = bounds([sb]);
  const pb = peaceBuf(); const pbox = bounds([pb]);
  geoKept = {
    sb, box, w: box.w, h: box.h, mid: 14 - box.x0, lights: tagged(sb, 'light', box, false).map(([x, y]) => [x, y]), bottom: 11 - box.y0,
    window: tagged(sb, 'gold', box, false).filter(([, y]) => y === 11 - box.y0 && true).filter(([x]) => x >= 12 - box.x0 && x <= 17 - box.x0),
    pb, pbox, pw: pbox.w, ph: pbox.h,
  };
  return geoKept;
}
let kept = null;
function pictures() {
  if (kept && !lostCanvas(kept.saucer)) return kept;
  const G = saucerGeo();
  kept = { saucer: toCanvas(G.sb, -G.box.x0, -G.box.y0, G.w, G.h), peace: toCanvas(G.pb, -G.pbox.x0, -G.pbox.y0, G.pw, G.ph) };
  return kept;
}

// Where the old letter saucer was drawn: 31 x 14 from (s.x, y), its middle 15 in; the peace sign
// stood up and to the right of its dome.
const OLD_MID = 15;
const BEAM = 20; // rows of beam under the saucer

/** A twinkle: a white heart and four pale arms (long while it is new). */
function twinkle(ctx, x, y, big) {
  ctx.fillStyle = '#fff6c2';
  ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
  if (big) { ctx.fillStyle = '#ffe266'; ctx.fillRect(x - 2, y, 1, 1); ctx.fillRect(x + 2, y, 1, 1); ctx.fillRect(x, y - 2, 1, 1); ctx.fillRect(x, y + 2, 1, 1); }
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1, 1);
}

/** The beam: a cone of soft light from (cx, y0) down, fading toward the ground and its sides. */
function beam(ctx, cx, y0, frame) {
  for (let k = 0; k < BEAM; k += 1) {
    const hw = 3 + k * 0.62;
    const ring = (k - frame * 1.5) % 7;
    const down = (1 - k / BEAM) ** 1.15;
    for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx += 1) {
      const e = Math.abs(dx + 0.5 - 0.5) / (hw + 0.5);
      if (e > 1) continue;
      let a = 0.5 * down * (1 - e * e) ** 0.8 + (ring > -1 && ring < 1 && e < 0.9 ? 0.09 * down : 0);
      a = Math.round(a * 16) / 16; // in a few even steps, like the old consoles' see-through light
      if (a <= 0) continue;
      ctx.fillStyle = `rgba(255,${e < 0.4 ? 246 : 232},${e < 0.4 ? 200 : 150},${a})`;
      ctx.fillRect(cx + dx, y0 + k, 1, 1);
    }
  }
  // a pool of light where it meets the ground
  const gy = y0 + BEAM; const rx = 3 + BEAM * 0.62 + 1;
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx += 1) {
    const d = (dx / rx) ** 2 + (dy / 2.6) ** 2;
    if (d > 1) continue;
    ctx.fillStyle = `rgba(255,236,160,${d < 0.4 ? 0.125 : 0.0625})`;
    ctx.fillRect(cx + dx, gy + dy, 1, 1);
  }
  // motes of light drifting up the beam
  for (let i = 0; i < 3; i += 1) {
    const k = BEAM - 2 - ((frame * 1 + i * 7) % (BEAM - 3));
    const x = cx + Math.round(Math.sin(frame / 4 + i * 2.1) * (1 + k * 0.3));
    ctx.fillStyle = i === 1 ? '#ffffff' : '#fff2b0';
    ctx.fillRect(x, y0 + k, 1, 1);
  }
}

/** Golden aliens zip by in flying saucers, stop for a moment and flash a peace sign. */
export function saucerLife(m) {
  let s = null;
  let next = 2000;
  let seen = null;
  const at = () => { const G = saucerGeo(); return { x: s.x + OLD_MID - G.mid, y: s.y + Math.round(Math.sin(s.t / 3)) }; };
  const showPeace = () => s.phase === 'wave' && Math.floor(s.t / 3) % 2 === 0;
  // what stays lit by night: the beam (withBeam), the running lights, the beam's window, the twinkles
  const shine = (ctx, withBeam) => {
    if (!seen) return;
    const G = saucerGeo(); const { x, y, frame, wave } = seen;
    if (wave && withBeam) beam(ctx, x + G.mid, y + G.h - 1, frame);
    G.lights.forEach(([lx, ly], i) => { ctx.fillStyle = LIGHTS[((i - frame) % 3 + 3) % 3]; ctx.fillRect(x + lx, y + ly, 1, 1); });
    if (wave) for (const [wx, wy] of G.window) { ctx.fillStyle = (wx + frame) % 3 ? '#fff2b0' : '#fffbe6'; ctx.fillRect(x + wx, y + wy, 1, 1); }
    const p = seen.peace;
    if (p) { twinkle(ctx, p.x - 2, p.y + 1, frame % 4 < 2); twinkle(ctx, p.x + G.pw + 1, p.y - 1, frame % 4 >= 2); twinkle(ctx, p.x + G.pw, p.y + G.ph - 1, false); }
  };
  return {
    step(t, view) {
      if (!s && t > next) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        s = { dir, x: dir > 0 ? -34 : m.aw + 5, y: rand(view.top + 15, Math.max(view.top + 16, view.bottom - 40)), stopAt: rand(m.aw * 0.3, m.aw * 0.6), wait: 0, phase: 'in', t: 0 };
      }
      if (!s) return;
      s.t += 1;
      if (s.phase === 'in') {
        s.x += s.dir * 3;
        if ((s.dir > 0 && s.x > s.stopAt) || (s.dir < 0 && s.x < s.stopAt)) { s.phase = 'wave'; s.wait = Math.round(FPS * 2); }
      } else if (s.phase === 'wave') {
        s.wait -= 1;
        if (s.wait <= 0) s.phase = 'out';
      } else {
        s.x += s.dir * 4;
        s.y -= 0.6;
        if (s.x < -40 || s.x > m.aw + 40) { s = null; next = t + rand(9000, 16000); }
      }
    },
    draw(ctx, frame) {
      seen = null;
      if (!s) return;
      ctx.imageSmoothingEnabled = false;
      const G = saucerGeo(); const P = pictures();
      const o = at();
      const wave = s.phase === 'wave';
      // the beam goes under the saucer (by night it is drawn over the night's colors instead)
      if (wave && !m.night) beam(ctx, o.x + G.mid, o.y + G.h - 1, frame);
      const [x, y] = partyAt(ctx, o.x, o.y, G.w, G.h);
      ctx.drawImage(P.saucer, x, y);
      seen = { x, y, frame, wave, peace: null };
      if (showPeace()) {
        // up and to the right of the dome, where the old one was
        const px = x + G.mid + 7; const py = y - G.ph + 1;
        ctx.drawImage(P.peace, px, py);
        seen.peace = { x: px, y: py };
      }
      shine(ctx, false);
    },
    glow(ctx) { shine(ctx, true); },
    /** For previews and tests: a saucer comes now. */
    hurry() { if (!s) next = 0; },
    /** Who is about (for tests): the saucer's picture, its phase, and whether the beam and the peace sign show. */
    about: () => {
      if (!s) return { saucer: null };
      const G = saucerGeo(); const o = at();
      return { saucer: { ...o, w: G.w, h: G.h, phase: s.phase, dir: s.dir, stopAt: s.stopAt, beam: s.phase === 'wave', peace: showPeace(), beamRows: BEAM } };
    },
  };
}
