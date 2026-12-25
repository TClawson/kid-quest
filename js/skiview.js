// The ski race seen from behind the skier (js/skirace.js), drawn in fine pixels (2 for each game
// pixel) on the field canvas.
//
// The "super scaler" view: the horizon a third of the way down, the map's own sky and far land
// above it (js/fieldart.js backSteps, sliding a little as you move across); below it the slope drawn
// row by row, each row one depth: flat spans of color in a few dithered steps that pale toward the
// horizon, the corduroy's rungs rushing at you, patches lying flat on the snow, the chutes' floors
// under the trees. Things stand on it as sprites, far to near, each at the ladder's size nearest its
// depth (js/skiart.js), anchored at its foot; the small ones are copied into the ground's pixels.
//
// The camera sits D_S game pixels behind the skier: the skier is always at life size at row Y_S.
// Rows: sigma(y) = (y - HZ) / R is the scale at row y (1 at the skier), its depth D_S / sigma. Every
// position is rounded to a whole fine pixel.
//
// Painting: everything a race needs (the sky, the ground's tones, every size of every thing and of
// both buddies) is painted while the start card and the 3-2-1 show, never in play: the race's "Go"
// waits for it (skirace.js ready()). Nothing on the hill moves then, and the hill is drawn once its
// ground is ready, not again until the painting is done (the HUD likewise, but for the 3-2-1): so
// painting has most of each frame, CARD_SLICE ms while the card waits for a tap and COUNT_SLICE in the
// 3-2-1 (its digits change only every 0.8 s: a few frames a second will do, each counted whole by the
// race's clock, skirace.js longFrames), SLICE otherwise. A step said to be heavy (a buddy's pose) is
// begun only if one as long as the longest yet would end within the slice. What was painted is kept
// for the next race (only the finish banner, as wide as each slope's piste, is painted again).
//
// Super skis see more of the hill: things come out of the haze farther away (the farthest drawn
// depth and the haze both reach gear.zoom times as far).
//
// The map's chaser (js/skichase.js) comes from behind the camera: between the buddy's row and HOME
// world px behind it (where it waits between lunges) it is drawn from the buddy's row down to below
// the screen's bottom edge, growing from life size to HOME_S, whatever the screen: only its head and
// shoulders show there. Its lunge's lane lies on the snow from the bottom edge to just past the buddy.
import { backSteps, drawSky, FZ } from './fieldart.js';
import { PAR } from './lakeart.js';
import { C, mixc } from './lakekit.js';
import { bayer } from './pixelkit.js';
import { paintSteps, groundTones, groundTex, floorOf, sizeK, LIFE, TOP, SIZES, RARITIES } from './skiart.js';
import { CRACK } from './skislope.js';
import { paintBuddy, HEAVY, scaredPose, sized } from './skibacks.js';
import { paintChaser, chaserSide, LANE, BACK_KS, BACK_USE } from './chaserbacks.js';
import { OWN_BACKS } from './chaserart.js';
import { CHASERS, chaserFor, APPEAR_T } from './chasers.js';
import { CHASE, laneX } from './skichase.js';
import { from, SKI_COLORS, PACE } from './skirules.js';
import { barFloor, boostAt } from './skihud.js';

export const D_S = 125; // the camera, behind the skier (game pixels)
const SIG_MIN = 0.105; // farther than this, things are not drawn (they come out of the haze here, as a few pixels)
const SIG_MAX = 2.1; // nearer than this (between the skier and you), they have gone by
const RUNG = 16; const RUNG_W = 5; // the corduroy: a line across the piste every 16 px, 5 px thick
const BLIT_K = 2; // sprites this small are copied into the ground's pixels (faster than drawImage)
const SKY_M = 24; // the sky kept this much wider each side, to slide as the camera drifts (fine px)
const CRACK_FAR = 4; // a crack this many rows deep or fewer: a row to each of its tones
const LAVA_FAR = 5; // a lava patch this many rows deep or fewer: a row to each of its tones
const LAVA_GLOW = [[6, 0.26], [3, 0.5]]; // its glow on the ground round it: [fine px beyond its sides (as many rows below its near edge, fewer above its far one), how warm]
const GLOW_RGB = [255, 138, 60];
const PAD_GLOW = [255, 190, 50]; // a boost pad's glow on the ground round it (until the buddy has had its burst)
const WELL_RGB = [112, 64, 226]; // a gravity well's reach: a faint violet ring, and one closing in toward the well
const WELL_SWIRL = 15; // its swirl's half width (world px; 1.7 times that down the hill)
const PAD_DUST = [{ color: '#fff3bf' }, { color: '#ffd43b' }, { color: '#ffc9e9' }]; const WELL_DUST = [{ color: '#ffffff' }, { color: '#e5dbff' }, { color: '#ffffff' }, { color: '#b197fc' }]; // (pale on the gold dust, a violet tail)
const TIDE_CZ = 2.6; // the tide's shine: a streak in the top line of every cell row this deep (world px)
const WALL_THIN = 0.55; // smaller than this (fine px a world px), every other slice of a wall is left out
const STEPS = 5; // tones from near to the haze
const HOME_S = SIZES[TOP - 2]; // the chaser's size at its place behind the buddy (the bottom edge)
const CHASER_PICS = Object.values(BACK_USE).reduce((n, ks) => n + ks.length, 4); // (its pictures from behind and its four side frames)
const HOME_SHOW = 0.42; // how much of it shows above the bottom edge there (its head and shoulders)
const RISE_SHOW = 0.62; // and at the fright, at twice life size
const TELL_SHOW = 0.26; const TIRED_SHOW = 1; // (while it tells its lunge: its lane shows; tired: as much of it as goes under the buddy's head)
const BESIDE_IN = 0.35; // (s) tired, it moves out from behind the buddy to beside it
/** How much of a chaser's picture q shows above the bottom edge when that share of its body does (its spray, stars and puffs above it besides). */
const shows = (q, share) => Math.round((q.top || 0) + (q.h - (q.top || 0)) * share);
const SHADOW = [22, 30, 72]; // the chaser's shadow on the ground
export const SLICE = 10; // ms of painting in a frame, at most (a step is begun only if it should end within it)
export const CARD_SLICE = 24; // the same while the start card waits for the first tap
export const COUNT_SLICE = 150; // and in the 3-2-1

const pack = (c) => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
const SPECK = new Map(); // (a speck's colour, packed)
/** The columns of a picture (q: { pic, w, h }) drawn in its top n rows: [first, last] (kept on it). */
function drawnCols(q, n) {
  n = Math.max(0, Math.min(q.h, Math.round(n)));
  const m = q.cols || (q.cols = new Map()); let r = m.get(n);
  if (!r) {
    const d = q.pic.d; let a = q.w; let b = -1;
    for (let y = 0; y < n; y += 1) for (let x = 0; x < q.w; x += 1) if (d[(y * q.w + x) * 4 + 3]) { if (x < a) a = x; if (x > b) b = x; }
    r = b < 0 ? [0, q.w - 1] : [a, b]; m.set(n, r);
  }
  return r;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const byDepth = (a, b) => b.z - a.z;
const now = () => performance.now();

const MAT = ['floor', 'floorDark', 'deep', 'piste', 'rung', 'edge', 'band', 'bandRung', 'ice', 'iceHi', 'powder', 'powderHi', 'shadow', 'lane', 'gully', 'log', 'logHi', 'track', 'print', 'glint', 'mark', 'haze', 'ring', 'light', 'bank', 'bankLo', 'pond', 'pondIce', 'trench', 'coral', 'coralHi',
  // the finished hills' own: the tide, the crevasses, the chutes' floors, the ground's texture
  'wet', 'wetHi', 'wetPink', 'damp', 'shallow', 'foam', 'crack', 'crackWall', 'crackHi', 'bridgeSnow', 'iceWall', 'aurora', 'stone', 'stoneLo', 'moat', 'plank', 'plankHi', 'sea', 'tex0', 'tex1', 'tex2',
  'lava', 'lavaHi', 'lavaHot', 'crust', 'crustHi', 'scorch', 'smear', 'smearHi', 'streak', 'streakHi',
  'basalt', 'basaltLo', 'obsidian', 'spring', 'lavaRiver', 'river', 'riverHi', 'bark', 'barkHi', 'temple', 'salt', 'rail', 'gold', 'canyon',
  'pad', 'padRim', 'padHi', 'padHot', 'padDim', 'well', 'wellCore', 'wellArm', 'wellArmLo', 'wellRim',
  'tubeFloor', 'dishIce', 'metal', 'metalLo', 'tread', 'cometIce', 'cometHi', 'wormLane', 'syrup', 'candyDeck', 'candyHi', 'goldIce', 'sparkle', 'skyGap', 'rainbowDeck',
  'ringIce', 'goldLo', 'nebula', 'nebulaHi', 'void', 'flare', 'flareHi', 'goldLine',
  'syrup0', 'syrup0Hi', 'syrup0Lo', 'syrup0Ice', 'syrup1', 'syrup1Hi', 'syrup1Lo', 'syrup1Ice', 'syrup2', 'syrup2Hi', 'syrup2Lo', 'syrup2Ice', 'pink', 'pinkHi', 'brine', 'brineHi', 'silver', 'silverHi', 'silverLo', 'pie', 'pieHi', 'flash'];
const M = Object.fromEntries(MAT.map((m, i) => [m, i]));
/** Shave Ice Mountain's syrup rivers (S.tide.flavor): each flavor's syrup, its shine, its dark edge, the ice it has soaked into. */
const SYRUP = [0, 1, 2].map((n) => ({ m: M[`syrup${n}`], hi: M[`syrup${n}Hi`], lo: M[`syrup${n}Lo`], ice: M[`syrup${n}Ice`] }));
/** What glows (lava): it fades toward the haze only this much of the way, so that it reads from the horizon down. */
const GLOWS = new Set(['lava', 'lavaHi', 'lavaHot', 'lavaRiver', 'padRim', 'padHi', 'padHot', 'wellArm', 'flare', 'flareHi']); const GLOW_FADE = 0.35;
/** What a chute's floor is made of: under (a bridge's gap), deck, hi (its lit edge); bank, bankLo, ice (an ice chute); lane; line (a ride's). */
const FLOOR = { under: 'gully', deck: 'log', hi: 'logHi', bank: 'bank', bankLo: 'bankLo', ice: 'ice', lane: 'lane', line: 'iceHi' };
const FLOORS = { 'pond-bridge': { under: 'pond', deck: 'pondIce', hi: 'iceHi' }, 'coral-arch': { under: 'trench', deck: 'coral', hi: 'coralHi' } };
/** A small whole-number hash (the ground's texture, a crack's jagged lips). */
const hash2 = (a, b) => { let h = (Math.imul(a, 0x9e3779b1) ^ Math.imul(b + 0x51ed27, 0x85ebca77)) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; return (h ^ (h >>> 12)) >>> 0; };

// what was painted, kept for the next races (a few of each: a new map, a switch back)
const KEEP = 3;
const kept = { sky: [], things: [], buddy: [], chaser: [] };
const find = (list, key) => list.find((e) => e.key === key)?.val;
const keep = (list, key, val) => { list.push({ key, val }); if (list.length > KEEP) list.shift(); return val; };

/** paintChaser (js/chaserbacks.js) for a chaser whose back js/chaserart.js draws (OWN_BACKS): the same pictures, a step at a time. */
function* paintOwnChaser(id, into) {
  into.backs = {}; into.side = {}; into.count = 0;
  for (const fr of Object.keys(BACK_USE)) { into.backs[fr] = []; for (const k of BACK_USE[fr]) { into.at = `${id} ${fr}:${k}`; into.backs[fr][k] = OWN_BACKS[id](fr, SIZES[k] * 2); into.count += 1; yield; } }
  for (const fr of ['cheer0', 'cheer1', 'run0', 'run1']) { into.side[fr] = [chaserSide(id, fr, false), chaserSide(id, fr, true)]; into.count += 1; yield; }
}

export class SkiView {
  /** o: { CW, CH } the field canvas, in fine pixels. */
  constructor(o) {
    this.set(o);
    this.work = { steps: 0, inPlay: 0, ms: 0, slices: 0, maxSlice: 0, painted: 0 };
  }

  set(o) {
    this.o = { ...this.o, ...o };
    const { CW, CH } = this.o;
    this.HZ = Math.round(CH / 3); this.Y_S = CH - 22; this.R = this.Y_S - this.HZ;
    this.G0 = this.HZ; this.rows = CH - this.G0;
    this.img = new ImageData(CW, this.rows); this.buf = new Uint32Array(this.img.data.buffer);
    this.rowZ = new Float64Array(this.rows); this.rowS = new Float64Array(this.rows); this.rowDz = new Float64Array(this.rows);
    this.slope = null; this.tones = null;
  }

  // ---------- painting, a slice at a time ----------
  /** Starts painting what this race needs (on a new slope: the banner only, when the rest is kept). */
  begin(race) {
    this.slope = race.S; this.race = race;
    // each chute's floor, as material numbers
    this.floors = race.S.sections.map((sc) => { const f = { ...FLOOR, ...(FLOORS[sc.sc.id] || floorOf(race.S.map, sc.sc.id) || {}) }; return Object.fromEntries(Object.entries(f).map(([k, m]) => [k, M[m]])); });
    this.done = false; this.ground = false; this.shown = null;
    this.gen = this.steps(race);
    this.heavy = Infinity; this.heavyNext = false;
    this.t0 = now();
  }

  /** Paints for up to SLICE ms (CARD_SLICE before the first tap, COUNT_SLICE in the 3-2-1). Returns whether everything is painted. */
  paint() {
    if (!this.gen) return true;
    const t0 = now(); const race = this.race;
    const slice = race.phase === 'ready' ? CARD_SLICE : race.phase === 'count' ? COUNT_SLICE : SLICE;
    // a step is started only when it should end within the slice: by the last one's length, or for
    // a step said to be heavy (a buddy's pose) by the longest such step yet (none yet: a slice of its own)
    let last = 0; let next = 0;
    do {
      const a = now();
      const r = this.gen.next();
      last = now() - a; this.work.maxStep = Math.max(this.work.maxStep || 0, last);
      if (this.heavyNext) this.heavy = this.heavy === Infinity ? last : Math.max(this.heavy, last); // (it learns from the first one)
      this.heavyNext = r.value === HEAVY;
      next = this.heavyNext ? this.heavy : last;
      this.work.steps += 1;
      if (race.phase === 'play' || race.phase === 'finish') this.work.inPlay += 1;
      if (r.done) { this.gen = null; this.done = true; this.readyMs = now() - this.t0; break; }
    } while (now() - t0 + next < slice);
    const ms = now() - t0;
    this.work.ms += ms; this.work.slices += 1; this.work.maxSlice = Math.max(this.work.maxSlice, ms);
    return this.done;
  }

  /** How far the painting has got (0 to 1), for the countdown's bar. */
  get progress() { return this.done ? 1 : this.need ? clamp(this.work.painted / this.need, 0, 0.99) : 0; }

  * steps(race) {
    const S = race.S; const { CW, CH } = this.o; const season = S.season; const map = S.hill.id;
    const P = this.P = { slope: S };
    const fresh = []; // pictures painted now: each drawn once off screen before "Go"
    this.work.painted = 0;
    // the sky: the map's own, a little wider than the view so that it can slide
    const skyKey = `${map}|${season}|${CW}|${this.HZ}`;
    let back = find(kept.sky, skyKey);
    if (!back) {
      this.at = 'sky';
      back = keep(kept.sky, skyKey, yield* backSteps(map, { W: CW / 2, wide: CW / 2 + 300, h: Math.ceil(this.HZ / 2), seed: 207, snowy: S.hill.snowy, autumn: season === 'autumn', front: false }));
      fresh.push(back.sky, ...back.clouds.map((c) => c.pic));
      yield;
    }
    P.back = back;
    // (the ground fades to the sky's lowest tone, or to the hill's own: the glacier's far snow stays snow)
    const low = Array.isArray(back.low) ? back.low : C(back.low); const own = groundTones(map, season).hazeTo;
    const hz = own ? C(own) : low;
    P.haze = hz; P.skyLow = low; P.sea = map === 'bg-ocean'; P.mud = !!race.S.slip;
    // the ground's tones: each material in STEPS steps toward the haze, a 4-pixel pattern per row
    const zoom = race.kid.gear.zoom || 1; this.zoom = zoom;
    const tKey = `${map}|${season}|${CW}x${CH}|${zoom}|${hz.join(',')}`;
    if (this.tones?.key !== tKey) {
      const tones = groundTones(map, season); tones.haze = hz;
      const rows = this.rows; const pats = new Uint32Array(MAT.length * rows * 4); const sol = new Uint32Array(MAT.length * rows); // (sol: the nearest step, undithered)
      const steps = new Float64Array(rows); for (let i = 0; i < rows; i += 1) steps[i] = this.hazeAt(i + this.G0) * (STEPS - 1);
      for (let m = 0; m < MAT.length; m += 1) {
        const t = tones[MAT[m]]; const near = typeof t === 'string' ? C(t) : t || hz;
        const fk = GLOWS.has(MAT[m]) ? GLOW_FADE : 1;
        const cols = Array.from({ length: STEPS }, (_, k) => pack(m === M.haze ? hz : mixc(near, hz, (fk * k) / (STEPS - 1))));
        for (let i = 0; i < rows; i += 1) {
          const y = i + this.G0; const v = steps[i]; const f = Math.floor(v);
          for (let x = 0; x < 4; x += 1) pats[(m * rows + i) * 4 + x] = cols[clamp(f + (v - f > bayer(x, y) ? 1 : 0), 0, STEPS - 1)];
          sol[m * rows + i] = cols[clamp(Math.round(v), 0, STEPS - 1)];
        }
        if (m % 4 === 3) yield;
      }
      this.tones = { key: tKey, pats, sol };
    }
    P.pats = this.tones.pats; P.sol = this.tones.sol;
    { const gt = groundTones(map, season); P.streak = [gt.light, gt.print].map((c) => C(c).join(',')); }
    const tex = groundTex(map, season); P.tex = tex && { ...tex, m: tex.mats.map((m) => M[m]) };
    this.ground = true; // the sky and the ground can be shown now
    yield;
    // every size of every thing on this hill (kept for the next race on it)
    const thKey = `${map}|${season}|${hz.join(',')}`;
    let th = find(kept.things, thKey);
    const kid = race.kidLook; const vis = race.visLook;
    const kidKey = `${JSON.stringify(kid)}|${race.kid.tier}|${hz.join(',')}|kid`;
    const visKey = `${JSON.stringify(vis)}|${race.vis.tier}|${hz.join(',')}|vis`;
    let kidL = find(kept.buddy, kidKey); let visL = find(kept.buddy, visKey);
    // (how much there is to paint, for the countdown's bar: about 13 a kind and variant; a buddy's
    // eight poses, then the kid's at life size and the visitor's at every size)
    // (and the map's chaser when one is rolled: its sizes a race draws, its four side frames, and the buddy's scared face)
    const cid = race.chaseAt != null ? chaserFor(map, season).id : null;
    const chKey = cid && `${cid}|${hz.join(',')}`; const scKey = `${kidKey}|scared`;
    let chL = cid ? find(kept.chaser, chKey) : null; let scared = cid ? find(kept.buddy, scKey) : null;
    this.need = (th ? 0 : 560) + 13 + (kidL ? 0 : 16) + (visL ? 0 : 112) + (cid && !chL ? CHASER_PICS : 0) + (cid && !scared ? 1 : 0);
    if (!th) {
      const into = { L: new Map(), count: 0 };
      for (const _ of paintSteps(map, season, hz, null, into)) { this.work.painted += 1; this.at = into.at; yield; } // eslint-disable-line no-unused-vars
      const lad = {};
      for (const [k, row] of into.L) { const [kind, v] = splitKey(k); (lad[kind] ||= [])[v] = row; for (const p of row) fresh.push(p.c); }
      th = keep(kept.things, thKey, { L: into.L, lad, alt: into.alt || {}, banners: new Map() });
    }
    P.lad = th.lad; P.alt = th.alt;
    // the finish banner is as wide as this slope's piste
    const bw = Math.round(S.fin.hw);
    let banner = th.banners.get(bw);
    if (!banner) {
      const into = { L: new Map(), count: 0 };
      for (const _ of paintSteps(map, season, hz, S.fin.hw * 4, into, ['banner'])) { this.work.painted += 1; this.at = into.at; yield; } // eslint-disable-line no-unused-vars
      banner = into.L.get('banner:0'); for (const p of banner) fresh.push(p.c);
      if (th.banners.size > 4) th.banners.clear();
      th.banners.set(bw, banner);
    }
    P.banner = banner;
    // the buddies: the kid at life size only (it always is), the visitor at every size
    if (!kidL) {
      const into = {};
      for (const s of paintBuddy(kid, SKI_COLORS[race.kid.tier], hz, into, [LIFE])) { this.work.painted += 1; this.at = `kid ${into.at}`; yield s; }
      for (const row of into.M.values()) for (const p of row) if (p) fresh.push(p.c);
      kidL = keep(kept.buddy, kidKey, into);
    }
    if (!visL) {
      const into = {};
      for (const s of paintBuddy(vis, SKI_COLORS[race.vis.tier], hz, into)) { this.work.painted += 1; this.at = `vis ${into.at}`; yield s; }
      for (const row of into.M.values()) for (const p of row) if (p) fresh.push(p.c);
      visL = keep(kept.buddy, visKey, into);
    }
    P.kid = kidL; P.vis = visL;
    // the map's chaser: from behind at every size its lunge passes through, its side frames, the lane's tones
    P.chaser = null; P.scared = null;
    if (cid) {
      if (!chL) {
        const into = {};
        for (const _ of OWN_BACKS[cid] ? paintOwnChaser(cid, into) : paintChaser(cid, into)) { this.work.painted += 1; this.at = `chaser ${into.at}`; yield; } // eslint-disable-line no-unused-vars
        const out = (q) => { q.c = q.pic.canvas(); q.w = q.pic.w; q.h = q.pic.h; fresh.push(q.c); return q; };
        for (const row of Object.values(into.backs)) for (const q of row) if (q) out(q);
        for (const pair of Object.values(into.side)) pair.forEach(out);
        chL = keep(kept.chaser, chKey, into);
      }
      if (!scared) { yield HEAVY; scared = keep(kept.buddy, scKey, sized(scaredPose(kid, SKI_COLORS[race.kid.tier]), LIFE, hz)); this.work.painted += 1; fresh.push(scared.c); }
      const lc = C(LANE[cid] || CHASERS[cid]?.lane || '#e03131');
      P.chaser = chL; P.scared = scared;
      P.laneCol = [lc, mixc(lc, [255, 255, 255], 0.72), mixc(lc, [27, 20, 48], 0.62), mixc(lc, [27, 20, 48], 0.22)].map(pack);
      yield;
    }
    // every new picture drawn once, off screen, so that none is first sent to the screen mid-race
    if (fresh.length) {
      const warm = document.createElement('canvas'); warm.width = 64; warm.height = 64; const wx = warm.getContext('2d');
      for (let i = 0; i < fresh.length; i += 1) { wx.drawImage(fresh[i], 0, 0); if (i % 40 === 39) yield; }
      wx.getImageData(0, 0, 1, 1);
    }
  }

  hazeAt(y) {
    const sig = (y - this.HZ) / this.R;
    if (sig <= 0.004) return 1;
    const d = D_S / sig;
    return clamp(1 - Math.exp(-Math.max(0, d - 120) / (650 * (this.zoom || 1))), 0, 1);
  }

  // ---------- the picture ----------
  /** Draws the race on the field canvas (painting first, before "Go"). */
  draw(ctx, race) {
    if (race.S !== this.slope) this.begin(race);
    if (!this.done && race.phase !== 'play' && race.phase !== 'finish') this.paint();
    if (!this.done) {
      // while painting, the picture is drawn only when there is more to show (the card is over it)
      if (this.ground && this.shown !== 'ground') { this.scene(ctx, race, false); this.shown = 'ground'; }
      else if (!this.shown) { ctx.fillStyle = '#e8f1fa'; ctx.fillRect(0, 0, this.o.CW, this.o.CH); this.shown = 'blank'; }
      return;
    }
    this.scene(ctx, race, true);
  }

  scene(ctx, race, sprites) {
    this.t0 = now();
    const P = this.P; const S = race.S; const { CW } = this.o;
    const buf = this.buf; const pats = P.pats; const rows = this.rows;
    const kid = race.kid; const camX = race.camX;
    const camZ = kid.z - D_S;
    this.camZ = camZ; this.camX = camX; this.kidZ = kid.z; this.race = race;
    this.sigMin = SIG_MIN / (this.zoom || 1);
    // each row's depth and scale
    for (let i = 0; i < rows; i += 1) {
      const sig = (i + this.G0 - this.HZ) / this.R;
      this.rowS[i] = 2 * sig; this.rowZ[i] = sig > 0.004 ? camZ + D_S / sig : Infinity;
      this.rowDz[i] = sig > 0.004 ? D_S / (this.R * sig * sig) : Infinity;
    }
    // ---------- the ground, row by row ----------
    // (a row of one tone, as every near row is, in one go; a dithered one four pixels at a time)
    const fill = (o, a, b, m, i) => {
      a = a < 0 ? 0 : a > CW ? CW : a | 0; b = b < 0 ? 0 : b > CW ? CW : b | 0;
      if (a >= b) return;
      const p = (m * rows + i) * 4; const p0 = pats[p]; const p1 = pats[p + 1]; const p2 = pats[p + 2]; const p3 = pats[p + 3];
      if (p0 === p1 && p1 === p2 && p2 === p3) { if (b - a > 12) buf.fill(p0, o + a, o + b); else for (let x = o + a; x < o + b; x += 1) buf[x] = p0; return; }
      let x = a;
      for (; x < b && x & 3; x += 1) buf[o + x] = pats[p + (x & 3)];
      for (; x + 3 < b; x += 4) { const q = o + x; buf[q] = p0; buf[q + 1] = p1; buf[q + 2] = p2; buf[q + 3] = p3; }
      for (; x < b; x += 1) buf[o + x] = pats[p + (x & 3)];
    };
    const dot = (o, x, w, m, i) => fill(o, x, x + w, m, i);
    const sol = P.sol; const solid = (o, a, b, m, i) => { a = a < 0 ? 0 : a > CW ? CW : a | 0; b = b < 0 ? 0 : b > CW ? CW : b | 0; if (a < b) buf.fill(sol[m * rows + i], o + a, o + b); };
    // (the lava's glow: what lies there, snow or ash, lit warm by k)
    const warm = (o, a, b, k, rgb = GLOW_RGB) => {
      a = a < 0 ? 0 : a > CW ? CW : a | 0; b = b < 0 ? 0 : b > CW ? CW : b | 0;
      for (let x = o + a; x < o + b; x += 1) { const c = buf[x]; const r0 = c & 255; const g0 = (c >>> 8) & 255; const b0 = (c >>> 16) & 255; buf[x] = (0xff000000 | (((b0 + (rgb[2] - b0) * k) | 0) << 16) | (((g0 + (rgb[1] - g0) * k) | 0) << 8) | ((r0 + (rgb[0] - r0) * k) | 0)) >>> 0; }
    };
    const zmin = this.rowZ[rows - 1]; const zmax = Math.min(S.zEnd, camZ + D_S / 0.02);
    const patches = this.pBuf || (this.pBuf = []); patches.length = 0;
    for (const q of S.patches) if (q.z + q.rz > zmin && q.z - q.rz < zmax) patches.push(q);
    const secs = this.sBuf || (this.sBuf = []); secs.length = 0;
    for (const s of S.sections) if (s.z1 + 20 > zmin && s.z0 - 20 < zmax) secs.push(s);
    const band = S.band;
    const crk = this.cBuf || (this.cBuf = []); crk.length = 0;
    for (const q of S.cracks) if (q.z + 12 > zmin && q.z - 12 < zmax) crk.push(q);
    // (each crack's rows: those its depth covers, at least three; few enough of them, it is drawn a row
    // to each of its tones)
    const crR = this.cR || (this.cR = []);
    for (let n = 0; n < crk.length; n += 1) {
      const q = crk[n]; let a = -1; let b = -1;
      for (let i = 0; i < rows; i += 1) {
        const zr = this.rowZ[i]; const d = this.rowDz[i]; if (!(zr < S.zEnd)) continue;
        if (zr - d * 0.5 <= q.z + CRACK.hz && zr + d * 0.5 >= q.z - CRACK.hz) { if (a < 0) a = i; b = i; } else if (a >= 0) break;
      }
      if (a >= 0 && b - a < 2) { if (b === a) a -= 1; b = a + 2; if (a < 0) { a = 0; b = 2; } if (b >= rows) { b = rows - 1; a = b - 2; } }
      crR[n] = { a, b, far: a >= 0 && b - a + 1 <= CRACK_FAR };
    }
    // (each lava patch's rows the same way, at least two)
    const lv = this.lBuf || (this.lBuf = []); lv.length = 0; const lvR = this.lR || (this.lR = []);
    for (const q of S.lava) if (q.z + q.rz * 1.4 > zmin && q.z - q.rz < zmax) lv.push(q);
    for (let n = 0; n < lv.length; n += 1) {
      const q = lv[n]; let a = -1; let b = -1;
      for (let i = 0; i < rows; i += 1) {
        const zr = this.rowZ[i]; const d = this.rowDz[i]; if (!(zr < S.zEnd)) continue;
        if (zr - d * 0.5 <= q.z + q.rz && zr + d * 0.5 >= q.z - q.rz) { if (a < 0) a = i; b = i; } else if (a >= 0) break;
      }
      if (a >= 0 && a === b) { if (b < rows - 1) b += 1; else a -= 1; }
      lvR[n] = { a, b, far: a >= 0 && b - a + 1 <= LAVA_FAR };
    }
    // (each boost pad's rows the same way, at least five: far off, its one chevron a row or so each)
    const pd = this.dBuf || (this.dBuf = []); pd.length = 0; const pdR = this.dR || (this.dR = []);
    for (const q of S.pads) if (q.z + q.rz > zmin && q.z - q.rz < zmax) pd.push(q);
    for (let n = 0; n < pd.length; n += 1) {
      const q = pd[n]; let a = -1; let b = -1;
      for (let i = 0; i < rows; i += 1) {
        const zr = this.rowZ[i]; const d = this.rowDz[i]; if (!(zr < S.zEnd)) continue;
        if (zr - d * 0.5 <= q.z + q.rz && zr + d * 0.5 >= q.z - q.rz) { if (a < 0) a = i; b = i; } else if (a >= 0) break;
      }
      if (a >= 0 && b - a < 4) { const m = Math.round((a + b) / 2); b = Math.min(rows - 1, m + 2); a = b - 4; }
      pdR[n] = { a, b, used: kid.pads.has(q.i) };
    }
    const wl = this.wBuf || (this.wBuf = []); wl.length = 0;
    for (const q of S.wells) if (q.z + q.rz > zmin && q.z - q.rz < zmax) wl.push(q);
    const tex = P.tex; const tide = S.tide; const t = race.t;
    let x0 = 0; let s = 0;
    const X = (w) => Math.round(x0 + w * s);
    for (let i = 0; i < rows; i += 1) {
      const z = this.rowZ[i]; s = this.rowS[i]; const o = i * CW;
      if (!(z < S.zEnd)) { fill(o, 0, CW, M.haze, i); continue; }
      x0 = CW / 2 - camX * s;
      const c = S.center(z); const pw = S.pw(z); const e = pw + S.dw(z);
      // the forest's floor (only beside what covers the middle), its shade just inside its edge
      const fa = X(c - e - 16); const fb = X(c + e + 16);
      fill(o, 0, fa, M.floor, i); fill(o, fb, CW, M.floor, i);
      fill(o, fa, X(c - e), M.floorDark, i); fill(o, X(c + e), fb, M.floorDark, i);
      fill(o, X(c - e), X(c - pw), M.deep, i); fill(o, X(c + pw), X(c + e), M.deep, i);
      // the piste: the corduroy's rungs where a row is fine enough to show them
      const dz = this.rowDz[i];
      const rung = dz < 2.6 && ((z % RUNG) + RUNG) % RUNG < RUNG_W;
      fill(o, X(c - pw), X(c + pw), rung ? M.rung : M.piste, i);
      // the hill's own ground: dashes of its stuff strewn a world cell at a time (they stay put)
      // (a thin texture, the sand's ripples or the ice's streaks, is a line at the top of its cell: near,
      // its lit crest and then its shade; far, where a row is thicker than the line, the row shows it)
      const tu = tex && tex.thin ? ((z % tex.cz) + tex.cz) % tex.cz : 0;
      if (tex && dz < tex.dz && (!tex.thin || tu < Math.max(tex.thin, dz))) {
        const zc = Math.floor(z / tex.cz); const span = e + 70; const nm = tex.m.length; const l0 = tex.len[0]; const dl = tex.len[1] - l0;
        const lit = tex.thin && dz < tex.thin * 0.5 && tu < tex.thin * 0.45;
        for (let k = 0; k < tex.n; k += 1) {
          const hh = hash2(zc, k); const xw = c - span + ((hh & 0xffff) / 65536) * 2 * span;
          if (!tex.piste && Math.abs(xw - c) < pw + 1) continue;
          const a = X(xw); fill(o, a, Math.max(a + 1, X(xw + l0 + dl * ((hh >>> 16) & 0xff) / 256)), lit ? tex.m[1] : tex.thin ? tex.m[0] : tex.m[(hh >>> 24) % nm], i);
        }
      }
      if (band) { const b = S.snowAt(z, c, pw); fill(o, X(b - S.bandHw), X(b + S.bandHw), rung ? M.bandRung : M.band, i); }
      // the tide's wet strip (over the snow band too): the sand a step darker and rosier, a damp rim
      // toward the dry ground, the sky's shine lying in it in thin streaks along the rows (still), and
      // on the sea's side (away from the piste's middle) a sliver of turquoise shallow water with the
      // foam on it: a scalloped white line washing in and out a little, a broken one just behind it
      // (where the strip crosses the middle, the sea's side hands over from one edge to the other)
      if (tide?.flavor) {
        // a syrup river: the ice stained beside it, a dark rim on its right side (the light comes from the
        // left), long glints winding down with the flow, a bright line along the left rim
        const tx = tide.at(z, c, pw); const hw = tide.hw + 0.9 * Math.sin(z * 0.11) + 0.5 * Math.sin(z * 0.31); const q = SYRUP[tide.flavor(z)];
        const span = (wa, wb, m) => { const a = X(wa); fill(o, a, Math.max(a + 1, X(wb)), m, i); };
        const soak = 1.6 + (hash2(Math.floor(z / 3), 7) % 5) * 0.4;
        span(tx - hw - soak, tx + hw + soak, q.ice); span(tx - hw, tx + hw, q.m); span(tx + hw - 1.8, tx + hw, q.lo);
        if (dz < 6) {
          span(tx - hw + 0.7, tx - hw + 1.6, q.hi);
          for (let k = 0; k < 3; k += 1) { // (they slide down the hill a little faster than you see the ice go by)
            const u = ((z - t * 30 + k * 23) / 46) % 1; const v = u < 0 ? u + 1 : u; if (v > 0.55 - k * 0.1) continue;
            const g = tx + (k - 1) * hw * 0.5 + Math.sin(z * 0.07 + k * 2) * 1.4; const th = 0.9 * Math.sin((v / (0.55 - k * 0.1)) * Math.PI) + 0.2; span(g - th, g + th, k === 1 ? M.foam : q.hi);
          }
        }
      } else if (tide) {
        const tx = tide.at(z, c, pw); const hw = tide.hw;
        const span = (wa, wb, m) => { const a = X(Math.min(wa, wb)); fill(o, a, Math.max(a + 1, X(Math.max(wa, wb))), m, i); };
        span(tx - hw, tx + hw, M.wet);
        span(tx - hw, tx - hw + 1.6, M.damp); span(tx + hw - 1.6, tx + hw, M.damp);
        // the shine: in some cell rows a thin streak at its own depth in the cell, off the middle by a
        // little, long, and toward the strip's ends a dash or two beyond it (far off, where a row is
        // deeper than a cell, every third cell row glints)
        const zc = Math.floor(z / TIDE_CZ); const hh = hash2(zc, 11); const tu = z - zc * TIDE_CZ - TIDE_CZ * ((hh >>> 4) & 7) / 10;
        if (dz < TIDE_CZ ? hh % 5 < 3 && tu >= 0 && tu < Math.max(0.3, dz) : hh % 3 === 0) {
          const m = hh & 1 ? M.wetHi : M.wetPink; const half = hw * (0.14 + 0.32 * ((hh >>> 8) & 0xff) / 255);
          const mid = tx + hw * 0.5 * (((hh >>> 16) & 0xff) / 255 - 0.5);
          span(mid - half, mid + half, m);
          if (dz < 2) for (let sd = -1; sd <= 1; sd += 2) { const g = mid + sd * (half + 0.8 + ((hh >>> (25 + sd)) & 3) * 0.5); if (Math.abs(g - tx) < hw - 2) span(g, g + sd * (0.7 + ((hh >>> 28) & 3) * 0.4), m); }
        }
        // the sea's side, and the foam on it
        const k = clamp(0.5 + (tx - c) / 16, 0, 1); // (how much the right edge is the sea's)
        for (let sd = -1; sd <= 1; sd += 2) {
          const wgt = sd > 0 ? k : 1 - k; if (wgt <= 0) continue;
          const e0 = X(tx + sd * hw); const wpx = Math.max(1, Math.round(wgt * clamp(2.2 * s, 1, 4)));
          const sc = 1.7 * Math.sqrt(Math.max(0, 1 - (2 * ((z / 7) % 1) - 1) ** 2)) + 0.5 * Math.sin(t * 1.7 + z * 0.05);
          const fpx = Math.max(1, Math.round(clamp(1.1 * s, 1, 2) * Math.min(1, wgt * 2)));
          const f0 = e0 - sd * (wpx + Math.max(0, Math.round(sc * s * wgt))); // the foam's front (on the sand's side)
          const broken = s >= 1.2 && wgt > 0.5 && hash2(Math.floor(z / 2.5), 5) % 3;
          if (sd > 0) { // water from the foam out to the edge, the second line in it
            fill(o, f0 + fpx, e0, M.shallow, i); fill(o, f0, f0 + fpx, M.foam, i);
            if (broken && f0 + fpx + 1 < e0 - 1) dot(o, f0 + fpx + 1, 1, M.foam, i);
          } else {
            fill(o, e0, f0 - fpx, M.shallow, i); fill(o, f0 - fpx, f0, M.foam, i);
            if (broken && f0 - fpx - 2 > e0) dot(o, f0 - fpx - 2, 1, M.foam, i);
          }
        }
      }
      const ew = Math.max(1, Math.round(s * 0.8));
      dot(o, X(c - pw), ew, M.edge, i); dot(o, X(c + pw) - ew, ew, M.edge, i);
      // patches lying flat on the snow: ice, deep powder, the trees' shadows
      for (const q of patches) {
        const u = (z - q.z) / q.rz; if (u <= -1 || u >= 1) continue;
        const half = q.rx * Math.sqrt(1 - u * u) * (q.kind === 'shadow' ? 1 : 0.85 + 0.15 * Math.sin(z * 0.07 + (q.seed || 0)));
        const a = X(q.x - half); const b = X(q.x + half);
        if (q.kind === 'ice') { fill(o, a, b, M.ice, i); if (Math.abs(u - 0.2) < 0.25 / Math.max(1, q.rz * 0.02)) fill(o, a + ((b - a) >> 2), a + ((b - a) >> 1), M.iceHi, i); } else if (q.kind === 'powder') { fill(o, a, b, M.powder, i); if (s > 0.25 && (Math.floor(z / 7) & 1)) fill(o, a, a + Math.max(1, (b - a) >> 3), M.powderHi, i); } else fill(o, a, b, M.shadow, i);
      }
      // the crevasses: across the hill (but for its bridge), seen across the crack to its far wall: its
      // snow lip, the wall's lit blue ice, the navy where it goes down. Near, each a band of its own
      // depth along jagged lips; from where the crack is a few rows deep (or less), a row each at least:
      // lip, blue, then navy, so that it keeps its depth to the horizon (solid tones, never dithered)
      for (let n = 0; n < crk.length; n += 1) {
        const q = crk[n]; const R = crR[n]; if (R.a < 0) continue;
        const xa = S.xAt(q.lo, z); const xb = S.xAt(q.hi, z); const ba = q.bx - q.bw; const bb = q.bx + q.bw;
        if (R.far) {
          if (i < R.a || i > R.b) continue;
          const k = i - R.a; const N = R.b - R.a + 1;
          const m = k === 0 ? M.crackHi : k >= N - Math.max(1, Math.round(N * 0.4)) ? M.crack : M.crackWall;
          solid(o, X(xa), X(Math.min(xb, ba)), m, i); solid(o, X(Math.max(xa, bb)), X(xb), m, i);
          continue;
        }
        const za = z - dz * 0.5; const zb = z + dz * 0.5;
        if (zb < q.z - CRACK.hz - 2 || za > q.z + CRACK.hz + 2) continue;
        for (let xw = xa; xw < xb; xw += 5) {
          const j = (hash2(q.i + 1, Math.floor(xw / 5)) % 7) / 2 - 1.5;
          const z0 = q.z - CRACK.hz + j; const z1 = q.z + CRACK.hz + j * 0.5;
          if (zb < z0 || za > z1) continue;
          const u = (z - z0) / (z1 - z0); const m = u < 0.4 ? M.crack : u < 0.84 ? M.crackWall : M.crackHi;
          const xe = Math.min(xb, xw + 5);
          if (xe <= ba || xw >= bb) solid(o, X(xw), X(xe), m, i);
          else { if (xw < ba) solid(o, X(xw), X(ba), m, i); if (xe > bb) solid(o, X(bb), X(xe), m, i); }
        }
      }
      // Cinder Cone's lava, lying on the ground: an irregular pool (lobed sides, a tongue running on
      // downhill), glowing orange, a yellow core with a white-hot seam that shifts a little, crust plates
      // floating on it; the cooled dark crust only along its near edge, thin; round it the snow or the ash
      // lit warm, two tones a few fine pixels wide, widest below its near edge. From where it is a few rows
      // deep (or less), a row to each tone: the glow, the core, the near crust (solid, never dithered; it
      // fades toward the haze only a third of the way: it shines)
      for (let n = 0; n < lv.length; n += 1) {
        const q = lv[n]; const R = lvR[n]; if (R.a < 0) continue;
        if (R.far) {
          if (i < R.a || i > R.b) continue;
          const k = i - R.a; const N = R.b - R.a + 1; const a = X(q.x - q.rx); const b = Math.max(a + 2, X(q.x + q.rx));
          const near = N >= 3 && k === N - 1; const core = !near && k > 0 && N >= 3 && Math.abs(k - (N - 1) / 2) <= Math.max(0.5, (N - 2) / 4);
          const inset = k === 0 || near ? Math.round((b - a) * 0.12) : 0;
          solid(o, a + inset, b - inset, near ? M.crust : M.lava, i);
          if (core) { const m = Math.round((b - a) * 0.24); solid(o, a + m, b - m, M.lavaHi, i); }
          continue;
        }
        const zz = z - q.z; if (zz < -q.rz * 1.1 - 9 * dz || zz > q.rz * 1.42 + 2 * dz) continue;
        // the glow: the pool's outline grown, the faint outer tone, then the warmer inner one
        for (const [gk, gm] of LAVA_GLOW) {
          const sp = this.lavaSpan(q, zz < 0 ? zz / (q.rz + gk * dz) : zz / (q.rz + gk * 0.4 * dz)); if (!sp) continue;
          warm(o, X(sp[0]) - gk, X(sp[1]) + gk, gm);
        }
        const u = zz / q.rz; const sp = this.lavaSpan(q, u); if (!sp) continue;
        const a = X(sp[0]); const b = Math.max(a + 1, X(sp[1])); const half = (sp[1] - sp[0]) / 2; const mid = (sp[0] + sp[1]) / 2;
        solid(o, a, b, M.lava, i);
        // (its near rim, the cooled crust, thin: where the pool a crust's depth nearer is not)
        const nr = this.lavaSpan(q, u - Math.max(1.1 * dz, 1) / q.rz);
        if (!nr) { solid(o, a, b, M.crust, i); continue; }
        const na = X(nr[0]); const nb = X(nr[1]); if (na > a) solid(o, a, Math.min(b, na), M.crust, i); if (nb < b) solid(o, Math.max(a, nb), b, M.crust, i);
        if (Math.abs(u) < 0.62) {
          const ch = half * 0.6 * Math.sqrt(1 - (u / 0.62) ** 2); solid(o, X(mid - ch), X(mid + ch), M.lavaHi, i);
          if (Math.abs(u) < 0.28) { const sx = mid + Math.sin(t * 1.3 + q.seed + z * 0.08) * ch * 0.35; const hw = ch * 0.35 * (1 - Math.abs(u) / 0.28); solid(o, X(sx - hw), Math.max(X(sx - hw) + 1, X(sx + hw)), M.lavaHot, i); }
        }
        // the crust's plates, floating on the glow (a few cells of the patch, each its own size)
        const pc = Math.floor(zz / 6); const ph = hash2(pc, q.seed + 3);
        if (ph % 3 === 0 && u < 1) {
          const px = mid + (((ph >>> 4) & 255) / 255 - 0.5) * half * 1.3; const pl = 1.2 + ((ph >>> 12) & 7) * 0.4;
          if (Math.abs(px - mid) + pl < half - 1.5) { const pa = X(px - pl); const pb = Math.max(pa + 1, X(px + pl)); solid(o, pa, pb, zz - pc * 6 < 1.2 ? M.crustHi : M.crust, i); }
        }
      }
      // Rainbow Slide's boost pads, lying flat: a dark plate with a lit rim, chevrons pointing down the
      // hill that light up one after another running forward, a glow on the ground round it. Far off,
      // where it is a few rows deep, one chevron a row each (a narrow tip, a wider row, the two arms):
      // it points the way from the horizon down. Once the buddy has had its burst, it goes dim
      for (let n = 0; n < pd.length; n += 1) {
        const q = pd[n]; const R = pdR[n]; if (R.a < 0 || i < R.a - 1 || i > R.b + 1) continue;
        const a0 = X(q.x - q.hw); const b0 = Math.max(a0 + 5, X(q.x + q.hw));
        if (i < R.a || i > R.b) { if (!R.used) warm(o, a0, b0, 0.32, PAD_GLOW); continue; }
        const g = Math.max(1, Math.round(s * 1.8)); if (!R.used) { warm(o, a0 - g, a0, 0.4, PAD_GLOW); warm(o, b0, b0 + g, 0.4, PAD_GLOW); }
        const N = R.b - R.a + 1; const k = i - R.a; const rim = Math.max(1, Math.round(s * 0.7));
        const big = N >= 9; const cr = big && (k === 0 || k === N - 1) ? rim : 0; const a = a0 + cr; const b = b0 - cr; // (its corners rounded)
        if (big && (k === 0 || k === N - 1)) { solid(o, a, b, R.used ? M.padDim : M.padRim, i); continue; }
        solid(o, a, b, M.pad, i); solid(o, a, a + rim, R.used ? M.padDim : M.padRim, i); solid(o, b - rim, b, R.used ? M.padDim : M.padRim, i);
        const nc = N >= 16 ? 3 : N >= 10 ? 2 : 1; const vv = big ? (k - 0.5) / (N - 2) : (k + 0.5) / N; // (0 its far end, 1 its near one, inside the rim)
        const A = 0.6 / nc; const T = Math.max((nc === 1 ? 0.5 : 0.42) / nc, 1.1 / N); const hi = (b - a) / 2 - rim; const mid = (a + b) / 2;
        const lit = nc === 1 ? (Math.floor(t * 4) & 1 ? 0 : -1) : nc - 1 - (Math.floor(t * 7) % (nc + 1)); // (running forward, a beat between)
        for (let j = 0; j < nc; j += 1) {
          const dv = vv - j / nc; const d0 = (dv - T) / A; const d1 = Math.min(0.9, dv / A); if (d1 < 0) continue;
          const m = R.used ? M.padDim : j === lit ? M.padHot : M.padHi;
          if (d0 <= 0) solid(o, Math.round(mid - d1 * hi), Math.max(Math.round(mid - d1 * hi) + 1, Math.round(mid + d1 * hi)), m, i);
          else if (d0 < d1) { const l0 = Math.round(mid - d1 * hi); const r0 = Math.round(mid + d0 * hi); solid(o, l0, Math.max(l0 + 1, Math.round(mid - d0 * hi)), m, i); solid(o, r0, Math.max(r0 + 1, Math.round(mid + d1 * hi)), m, i); }
        }
      }
      // Golden Comet Trail's gravity wells: the reach a faint dashed violet ring on the ground, a second
      // ring closing in toward the well again and again (the pull's way), and at the piste's edge a dark
      // swirl, its gold arms turning in to a black middle
      for (const w of wl) {
        const u = (z - w.z) / w.rz; if (u <= -1.02 || u >= 1.02) continue;
        const du = (dz * 0.5) / w.rz; const rw = Math.max(1, Math.round(s * 1.1));
        const ringAt = (fr, k, dash) => { // (the outline's pixels in this row: between where it crosses the row's far and near edges)
          const h = (v) => (Math.abs(v) < fr ? w.rx * fr * Math.sqrt(1 - (v / fr) ** 2) : 0);
          const hA = h(u - du); const hB = h(u + du); if (!hA && !hB && Math.abs(u) >= fr) return;
          const lo = Math.min(hA, hB); const hiH = Math.max(hA, hB);
          const ph = Math.asin(clamp(u / fr, -1, 1));
          for (let sd = -1; sd <= 1; sd += 2) {
            if (dash && Math.floor(((sd > 0 ? ph : Math.PI - ph) + 7) * (11 / Math.PI)) & 1) continue;
            const xa = X(w.x + sd * lo); const xb = X(w.x + sd * hiH);
            const l = Math.min(xa, xb); const r = Math.max(Math.max(xa, xb), l + rw);
            warm(o, l, r, k, WELL_RGB);
          }
        };
        if (Math.abs(u) < 1.02) ringAt(1, 0.5, true);
        for (let h = 0; h < 2; h += 1) { const fr = 1 - (((t * 0.5 + h * 0.5 + w.seed * 0.013) % 1) + 1) % 1; if (fr > 0.3 && Math.abs(u) < fr + du) ringAt(fr, 0.18 + 0.36 * (1 - fr), false); }
        const rzc = WELL_SWIRL * 1.7; const uz = (z - w.z) / rzc; if (uz <= -1 || uz >= 1) continue;
        const half = WELL_SWIRL * Math.sqrt(1 - uz * uz); const xa = X(w.x - half); const xb = Math.max(xa + 1, X(w.x + half));
        const rot = t * 2.4 * w.side;
        for (let px = Math.max(0, xa); px < Math.min(CW, xb); px += 1) {
          const ex = ((px + 0.5 - x0) / s - w.x) / WELL_SWIRL; const r = Math.hypot(ex, uz);
          const f = ((((Math.atan2(uz, ex) * w.side - 5.2 * r - rot * w.side) * (3 / (2 * Math.PI))) % 1) + 1) % 1;
          const m = r < 0.22 ? M.wellCore : f < 0.36 ? (r < 0.62 ? M.wellArm : M.wellArmLo) : r > 0.86 ? M.wellRim : M.well;
          buf[o + px] = sol[m * rows + i];
        }
      }
      // the chutes' floors under the trees, each kind its own (and some shortcuts their own)
      for (const sc of secs) {
        const fl = this.floors[sc.i];
        if (z < sc.z0 - 4 || z > sc.z1 + 8) continue;
        const lx = sc.line(Math.min(sc.z1, Math.max(sc.z0, z)));
        const L = sc.launch;
        if (L) { // the jump: a floor to the ramp, the forest under the flight, the landing's clearing
          const u = (z - L.land.z) / 54;
          if (u > -1 && u < 1) { const half = 32 * Math.sqrt(1 - u * u); fill(o, X(L.land.x - half), X(L.land.x + half), fl.lane, i); }
          if (z < L.z + 6 || z > L.land.z + 30) fill(o, X(lx - 14), X(lx + 14), fl.lane, i);
          continue;
        }
        const g = sc.gully && z >= sc.gully.z0 && z <= sc.gully.z1;
        if (g) { // a narrow bridge over a gap
          fill(o, X(lx - 17), X(lx + 17), fl.under, i); fill(o, X(lx - 4), X(lx + 4), fl.deck, i); dot(o, X(lx - 4), Math.max(1, Math.round(s)), fl.hi, i);
        } else if (sc.kind === 'ice') { // a slippery chute between banks
          fill(o, X(lx - 17), X(lx - 12), fl.bank, i); fill(o, X(lx + 12), X(lx + 17), fl.bank, i);
          fill(o, X(lx - 12), X(lx + 12), fl.ice, i);
          dot(o, X(lx - 12), Math.max(1, Math.round(s)), fl.bankLo, i); dot(o, X(lx + 12) - Math.max(1, Math.round(s)), Math.max(1, Math.round(s)), fl.bankLo, i);
        } else fill(o, X(lx - 14), X(lx + 14), sc.kind === 'ride' ? fl.ice : fl.lane, i);
        if (sc.kind === 'ride') { const rx = S.rideLine(sc, z); fill(o, X(rx - 3), X(rx + 3), fl.line, i); }
      }
      // the start and the finish lines
      if (Math.abs(z - S.len) < 3 || (z > -2 && z < 2)) {
        const cell = Math.max(1, Math.round(4 * s));
        for (let xx = X(c - pw); xx < X(c + pw); xx += cell) dot(o, xx, cell, (Math.floor((xx - X(c - pw)) / cell) + (z > S.len ? 1 : 0)) & 1 ? M.mark : M.piste, i);
      }
    }
    const tA = now();
    // tracks in the snow: both riders' marks, where each row's depth falls between two of them
    for (const p of [race.vis, kid]) this.tracks(p.marks, 8 * S.F);
    // Red Rock Dunes' wind: streaks of sand blown low over the ground the way it blows there (so the
    // next stretch's wind shows before it pushes): thin lines in some cell rows, moving, a light head
    if (S.weeds.length) this.windStreaks(S, race.t);
    // prints, glints, light and the landing's ring at the chutes' ways in
    const dz0 = camZ + D_S / SIG_MAX;
    for (let j = from(S.decals, dz0 - 60), d; (d = S.decals[j]) && d.z < camZ + D_S / 0.12; j += 1) {
      if (d.kind === 'ring') { this.ring(d); continue; }
      const pr = this.project(d.z, d.x, camX); if (!pr) continue;
      const i = pr.y - this.G0; if (i < 0 || i >= rows) continue;
      const w = Math.max(1, Math.round(pr.s * 1.2));
      if (d.kind === 'print') dot(i * CW, pr.x, w, M.print, i);
      else if (d.kind === 'light') dot(i * CW, pr.x - 2 * w, 4 * w, M.light, i);
      else if (Math.floor(race.t * 3 + d.k) % 3 === 0) dot(i * CW, pr.x, w, M.glint, i);
    }
    // the chaser's lane and its shadow, on the snow
    if (sprites && race.chase && P.chaser) this.chaseGround(race);
    // ---------- what stands on the slope, far to near ----------
    const tB = now();
    const list = sprites ? this.gather(race, camZ, camX) : [];
    list.sort(byDepth);
    // (far to near into the ground's pixels: the small things, and the specks among them, so that
    // a far pad's sparks or a well's dust do not send everything nearer to the 2D context; a speck's
    // part above the ground's first row is drawn over the sky, before anything nearer)
    let n = 0; const late = this.late || (this.late = []); late.length = 0;
    for (; n < list.length; n += 1) { const it = list[n]; if (!(it.blit ? (this.blit(it), true) : it.fx && this.speck(it, late))) break; }
    const tC = now();
    ctx.putImageData(this.img, 0, this.G0);
    const tD = now();
    // the sky, drawn afresh every third frame: what moves in it (clouds, stars) moves slowly; in between,
    // the last one is shown again (the northern lights, a few hundred strokes, sway slower still: every
    // sixth frame). It is kept SKY_M wider each side: when the camera drifts, it slides (the whole sky
    // moves as one), drawn again only when it has slid that far (a sky with bubbles or sparks at fixed
    // places on the view is drawn as it is seen, again whenever the camera has moved it a pixel)
    const cam = clamp(150 + camX * 0.35, 0, 300); const b = P.back; const far = Math.round(cam * FZ * PAR);
    const m = b.live.bubbles || b.live.embers ? 0 : SKY_M;
    if (!this.skyC || this.skyC.height !== this.HZ || this.skyC.width !== CW + 2 * m) { this.skyC = document.createElement('canvas'); this.skyC.width = CW + 2 * m; this.skyC.height = Math.max(1, this.HZ); this.skyAt = null; }
    if (this.skyB?.of !== b || this.skyB.VW !== b.VW + 2 * m) this.skyB = { ...b, VW: b.VW + 2 * m, of: b };
    this.skyN = (this.skyN || 0) + 1;
    if (this.skyAt == null || Math.abs(far - this.skyAt) > m || this.skyN % (b.live.aurora ? 6 : 3) === 0) {
      const sx = this.skyC.getContext('2d'); sx.save(); sx.translate(0, this.HZ - b.FS);
      sx.fillStyle = `rgb(${P.skyLow.join(',')})`; sx.fillRect(0, 0, CW + 2 * m, b.FS);
      drawSky(sx, this.skyB, race.t, m ? (far - m) / (FZ * PAR) : cam); // (as if the view began m to the left)
      sx.restore(); this.skyAt = far;
    }
    ctx.drawImage(this.skyC, this.skyAt - far - m, 0);
    for (const it of late) { ctx.fillStyle = it.fx.color; ctx.fillRect(it.x, it.y, it.w, Math.min(it.w, this.G0 - it.y)); }
    const tE = now();
    // what is nearer than you and over you is seen through (it would hide you going into a gap)
    let kb = null;
    for (; n < list.length; n += 1) {
      const it = list[n];
      if (it.fx) { ctx.fillStyle = it.fx.color; ctx.fillRect(it.x, it.y, it.w, it.w); continue; }
      const box = it.rider ? this.riderBox(it) : null;
      if (it.rider && !box) continue;
      const bx0 = box ? box[0] : it.x; const by0 = box ? box[1] : it.y; const bx1 = box ? box[2] : it.x + it.pic.w; const by1 = box ? box[3] : it.y + it.pic.h;
      const over = kb && !it.kid && !it.chaser && bx0 < kb[2] && bx1 > kb[0] && by0 < kb[3] && by1 > kb[1];
      if (over) ctx.globalAlpha = 0.45;
      if (it.rider) this.drawRider(ctx, it); else ctx.drawImage(it.c, it.x, it.y);
      if (over) ctx.globalAlpha = 1;
      if (it.kid) kb = box;
    }
    // speed: short streaks at the picture's two edges while tucked or boosted, moving outward and
    // down; at top speed always, more and longer
    const top = kid.fac > PACE.low + 0.05;
    if (sprites && (race.phase === 'play' || race.phase === 'finish') && kid.v > 0.7 * S.pace * PACE.low && (kid.tuck || kid.boostT > 0 || top) && !kid.done) this.streaks(ctx, race, (kid.boostT > 0 ? 12 : kid.tuck ? 7 : 5) + (top ? 5 : 0), top);
    const tF = now();
    this.prof = [tA - this.t0, tB - tA, tC - tB, tD - tC, tE - tD, tF - tE];
    this.last = { sprites: list.length, blits: n };
  }

  /**
   * Cinder Cone's lava pool across the hill at u (down the hill: -1 its near end, 1 the hit area's far
   * end; its tongue runs on to 1.36): [left, right] in world px, or null. The hit area's ellipse
   * (skirules.js) with lobes bulging out to alternate sides, and a tongue running on downhill and off
   * to one side: lopsided, never a clean ellipse, and the hit area is always lava.
   */
  lavaSpan(q, u) {
    let l = Infinity; let r = -Infinity;
    const lobe = (cx, cu, rx, ru) => { const v = (u - cu) / ru; if (v <= -1 || v >= 1) return; const h = rx * Math.sqrt(1 - v * v); if (cx - h < l) l = cx - h; if (cx + h > r) r = cx + h; };
    const sd = q.seed % 2 ? 1 : -1; const k = (q.seed % 5) / 5;
    lobe(q.x, 0, q.rx, 1); // (the hit area)
    lobe(q.x - sd * q.rx * 0.5, -0.55 + 0.08 * k, q.rx * 0.86, 0.42); // (lobes to alternate sides)
    lobe(q.x + sd * q.rx * 0.56, 0.08 + 0.1 * k, q.rx * 0.8, 0.4);
    lobe(q.x - sd * q.rx * 0.36, 0.6, q.rx * 0.6, 0.3);
    // (the tongue, running on downhill and off to one side)
    const tv = (u - 0.8) / 0.56;
    if (tv > 0 && tv < 1) { const cx = q.x + sd * q.rx * (0.15 + 0.95 * tv); const h = q.rx * (0.3 - 0.12 * tv) * Math.sqrt(1 - tv ** 4); if (cx - h < l) l = cx - h; if (cx + h > r) r = cx + h; }
    return r > l ? [l, r] : null;
  }

  /** The wind's sand streaks (see scene). */
  windStreaks(S, t) {
    const { CW } = this.o; const rows = this.rows; const pats = this.P.pats; const buf = this.buf; const CZ = 4.5;
    for (let i = 0; i < rows; i += 1) {
      const z = this.rowZ[i]; const dz = this.rowDz[i]; if (!(z < S.len) || dz > 6) continue;
      const zc = Math.floor(z / CZ); const hh = hash2(zc, 23); if (hh % 3) continue;
      if (z - zc * CZ - CZ * ((hh >>> 3) & 3) / 4 > Math.max(0.5, dz) || z - zc * CZ - CZ * ((hh >>> 3) & 3) / 4 < 0) continue;
      const dir = S.windAt(z) > 0 ? 1 : -1; const c = S.center(z); const span = S.pw(z) + S.dw(z); const s = this.rowS[i];
      const len = 4 + ((hh >>> 8) & 7); const u = ((((hh >>> 12) & 0xffff) / 65536) * 2 * span + t * 70 * dir) % (2 * span);
      const xw = c - span + (u < 0 ? u + 2 * span : u);
      const a = Math.round(CW / 2 + (xw - this.camX) * s); const b = Math.round(CW / 2 + (xw - dir * len - this.camX) * s);
      const xa = Math.max(0, Math.min(a, b)); const xb = Math.min(CW, Math.max(a, b) + 1); const o = i * CW;
      const p = (M.streak * rows + i) * 4; const ph = (M.streakHi * rows + i) * 4;
      for (let x = xa; x < xb; x += 1) buf[o + x] = pats[(Math.abs(x - a) < Math.max(1, s * 0.8) ? ph : p) + (x & 3)];
    }
  }

  /** The jump's landing clearing: a ring lying on the snow (its ends filled across, its sides two marks). */
  ring(d) {
    const { CW } = this.o; const rows = this.rows; const pats = this.P.pats; const buf = this.buf;
    const rzz = d.rz * 1.6;
    for (let i = 0; i < rows; i += 1) {
      const u = (this.rowZ[i] - d.z) / rzz; if (!(u > -1 && u < 1)) continue;
      const s = this.rowS[i]; const half = d.rz * Math.sqrt(1 - u * u);
      const xa = Math.round(CW / 2 + (d.x - half - this.camX) * s); const xb = Math.round(CW / 2 + (d.x + half - this.camX) * s);
      const w = Math.max(1, Math.round(s * 1.6));
      const p = (M.ring * rows + i) * 4; const o = i * CW;
      const put = (a, b) => { for (let x = Math.max(0, a); x < Math.min(CW, b); x += 1) buf[o + x] = pats[p + (x & 3)]; };
      if (Math.abs(u) > 0.86) put(xa, xb); else { put(xa, xa + w); put(xb - w, xb); }
    }
  }

  /** Speed lines, in whole fine pixels, never over the middle of the picture (the piste). */
  streaks(ctx, race, n, strong = false) {
    const { CW } = this.o; const top = this.HZ + this.R * 0.2; const bot = this.Y_S;
    const vx = CW / 2; const vy = this.HZ; // they fly away from the vanishing point
    // a light head and a tail in the ground's own shade (snow's blue-grey, sand's tan): one shows on
    // the trees, the other on the ground
    const [head, tail] = this.P.streak;
    for (let i = 0; i < n; i += 1) {
      const t = race.t * 2.6 + i * 0.618; const life = Math.floor(t); const ph = t - life;
      const h = (k) => { const x = Math.sin((life * 12.9898 + i * 78.233 + k * 37.719) * 43758.5453); return x - Math.floor(x); };
      const left = (i + life) % 2 === 0;
      const x0 = left ? h(1) * CW * 0.14 : CW - h(1) * CW * 0.14; const y0 = top + h(2) * (bot - top);
      let dx = x0 - vx; let dy = y0 - vy; const d = Math.hypot(dx, dy); dx /= d; dy /= d;
      const go = ph * (strong ? 40 : 30); const len = Math.round((8 + ph * 10) * (strong ? 1.5 : 1)); const a = (Math.min(1, (strong ? 1.1 : 0.9) * (1 - ph * 0.7))).toFixed(2);
      let lx = null; let ly = null;
      for (let k = 0; k < len; k += 1) {
        const x = Math.round(x0 + dx * (go - k)); const y = Math.round(y0 + dy * (go - k));
        if (x === lx && y === ly) continue; lx = x; ly = y;
        if (x < 0 || x >= CW || Math.abs(x - vx) < CW * 0.3) continue;
        ctx.fillStyle = `rgba(${k < 2 ? head : tail},${a})`; ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  /** World to screen: { x, y (the foot's row), s (fine px for each world px), sig } or null. */
  project(z, x, camX = this.camX) {
    const dz = z - this.camZ; if (dz <= 1) return null;
    const sig = D_S / dz;
    return { x: Math.round(this.o.CW / 2 + (x - camX) * 2 * sig), y: Math.round(this.HZ + this.R * sig), s: 2 * sig, sig };
  }

  tracks(marks, gapMax) {
    if (marks.length < 2) return;
    const mud = this.P.mud;
    const { CW } = this.o; const rows = this.rows; const pats = this.P.pats;
    let j = marks.length - 1;
    for (let i = rows - 1; i >= 0; i -= 1) {
      const z = this.rowZ[i]; if (!(z < marks[marks.length - 1].z)) break;
      while (j > 0 && marks[j - 1].z > z) j -= 1;
      if (j === 0 || marks[j - 1].z > z || marks[j].z < z) { if (marks[0].z > z) continue; }
      const a = marks[Math.max(0, j - 1)]; const b = marks[j];
      if (b.z - a.z > gapMax) continue; // (a jump: no tracks under it)
      const x = a.x + (b.x - a.x) * ((z - a.z) / Math.max(1e-6, b.z - a.z));
      const s = this.rowS[i]; const sx = Math.round(CW / 2 + (x - this.camX) * s);
      const w = Math.max(1, Math.round(s * (mud ? 1.5 : 0.9))); const sp = Math.round(3 * s);
      const p = ((mud ? M.smear : M.track) * rows + i) * 4; const o = i * CW;
      // (in the mud the tracks are wide and smeared out to the side the buddy slid)
      const sl = mud ? a.s || 0 : 0; const ext = Math.round(Math.min(5, Math.abs(sl) * 0.4) * s); const ea = sl < 0 ? ext : 0; const eb = sl > 0 ? ext : 0;
      for (const xx of [sx - sp - w, sx + sp]) for (let k = -ea; k < w + eb; k += 1) { const X = xx + k; if (X >= 0 && X < CW) this.buf[o + X] = pats[p + (X & 3)]; }
    }
  }

  gather(race, camZ, camX) {
    const P = this.P; const S = race.S; const lad = P.lad;
    const z0 = camZ + D_S / SIG_MAX; const z1 = camZ + D_S / this.sigMin;
    const { CW } = this.o; const half = CW / 2; const HZ = this.HZ; const R = this.R;
    const out = this.items || (this.items = []); const pool = this.pool || (this.pool = []);
    let n = 0;
    const item = () => { const it = pool[n] || (pool[n] = { z: 0, c: null, pic: null, x: 0, y: 0, blit: false, rider: null, pr: null, kid: false, fx: null, w: 0, ref: null, k: 0, chaser: false }); it.rider = null; it.fx = null; it.blit = false; it.kid = false; it.ref = null; it.chaser = false; out[n] = it; n += 1; return it; };
    const add = (z, x, kind, v, ref) => {
      const dz = z - camZ; if (dz <= 1) return;
      const sig = D_S / dz; const sx = Math.round(half + (x - camX) * 2 * sig); const sy = Math.round(HZ + R * sig);
      const k = sizeK(sig);
      const rowsOf = kind === 'banner' ? [P.banner] : lad[kind]; if (!rowsOf) return;
      const pic = (rowsOf[v] || rowsOf[0])[k];
      const X = sx - pic.ax; if (X > CW || X + pic.w < 0) return;
      const it = item(); it.z = z; it.c = pic.c; it.pic = pic; it.x = X; it.y = sy - pic.ay - pic.lift; it.blit = k <= BLIT_K; it.ref = ref; it.k = k;
    };
    // (a thing with two frames shows them by turns, each its own moment)
    const alt = P.alt; const T = race.t;
    const kindOf = (t) => { const a = alt[t.kind]; return a && (Math.floor(T * a.fps + (t.v || 0) * 0.5 + t.z * 0.013) & 1) ? a.kind : t.kind; };
    // (the walls' slices, an alley's and a chute's sides, stand close: far off, where they are small and
    // overlap, every other one is enough)
    const thin = camZ + (2 * D_S) / WALL_THIN;
    for (let i = from(S.trees, z0), t; (t = S.trees[i]) && t.z < z1; i += 1) {
      if (t.row <= -2 && t.v & 2 && t.z > thin) continue;
      add(t.z, t.x, alt[t.kind] ? kindOf(t) : t.kind, t.v, t);
    }
    for (let i = from(S.things, z0), t; (t = S.things[i]) && t.z < z1; i += 1) {
      if (t.kind === 'flag') {
        // the landing clearing's flags are yellow; a gate's light up as you pass
        const lit = t.gate < 0 || race.passed.get(t.gate) > race.t - 0.5;
        add(t.z, t.x, lit ? 'flagY' : t.gate % 2 ? 'flagB' : 'flagR', t.side > 0 ? 0 : 1, t);
      } else if (t.kind === 'sign') add(t.z, t.x, 'sign', RARITIES.indexOf(t.rarity) * 2 + (t.side > 0 ? 1 : 0), t);
      else if (t.kind === 'wayin') add(t.z, t.x, `wayin-${t.id}`, 0, t);
      else if (t.kind === 'launch') add(t.z, t.x, `launch-${t.id}`, 0, t);
      else add(t.z, t.x, alt[t.kind] ? kindOf(t) : t.kind, t.v || 0, t);
    }
    // Red Rock Dunes' tumbleweeds, rolling across the hill with the wind (two frames, turning)
    for (const wd of S.weeds) {
      if (wd.z < z0 || wd.z > z1) continue;
      const span = S.pw(wd.z) + S.dw(wd.z) + 20; const dir = S.windAt(wd.z) > 0 ? 1 : -1;
      const u = ((wd.ph * 2 * span + T * 46 * wd.sp * dir) % (2 * span) + 2 * span) % (2 * span);
      add(wd.z, S.center(wd.z) - span + u, Math.floor(T * 6 * wd.sp) & 1 ? 'weed~1' : 'weed', 0, wd);
    }
    // (a boost pad the buddy has not had yet: sparks rising off it; a gravity well: gold dust spiralling
    // in to its middle from the rim of its reach, again and again)
    const dust = (z, x, y, c, k = 0.9) => {
      const dz = z - camZ; if (dz <= 1) return; const sig = D_S / dz; if (sig > SIG_MAX || sig < this.sigMin) return;
      const s = 2 * sig; const it = item(); it.z = z; it.fx = c; it.w = Math.max(1, Math.round(s * k));
      it.x = Math.round(half + (x - camX) * s); it.y = Math.round(HZ + R * sig) - Math.round(y * s);
    };
    for (const q of S.pads) {
      if (q.z < z0 || q.z > z1 || race.kid.pads.has(q.i)) continue;
      for (let j = 0; j < 8; j += 1) { const ph = (T * 0.9 + j / 8 + q.i * 0.37) % 1; const h = Math.sin(j * 12.9898 + q.i * 78.233) * 43758.5453; const f = h - Math.floor(h); dust(q.z + (((f * 7) % 1) - 0.5) * q.rz * 1.4, q.x + (f - 0.5) * q.hw * 1.6, 1 + ph * 22, PAD_DUST[j % 3]); }
    }
    for (const w of S.wells) {
      if (w.z + w.rz < z0 || w.z - w.rz > z1) continue;
      for (let j = 0; j < 18; j += 1) for (let tl = 0; tl < 2; tl += 1) { // (each speck and its violet tail, a moment behind it)
        const ph = (T * 0.42 + j / 18 + w.seed * 0.01 - tl * 0.035) % 1; const r = 1 - ph; const a = j * 2.39996 + w.side * ph * 3.4;
        dust(w.z + Math.sin(a) * r * w.rz * 0.92, w.x + Math.cos(a) * r * w.rx * 0.92, 0.6 + 3 * r, tl ? WELL_DUST[3] : WELL_DUST[j % 3], tl ? 0.9 : 1.2);
      }
    }
    // the riders
    for (const p of [race.vis, race.kid]) {
      const pr = this.project(p.z, p.x, camX); if (!pr) continue;
      if (p === race.vis && (pr.sig > SIG_MAX || pr.sig < this.sigMin)) continue;
      // up a ramp or in the air, a rider is above what it rides over: drawn after it (with its shadow)
      const up = p.air > 0 || p.ground > 0 ? 1e4 : 0;
      const it = item(); it.z = p.z - up + (p === race.kid ? 0.01 : 0); it.rider = p; it.pr = pr; it.kid = p === race.kid;
    }
    // the map's chaser
    this.chAt = null;
    if (race.chase && P.chaser) {
      const sp = this.chaserSpot(race);
      if (sp && sp.x < CW && sp.x + sp.q.w > 0 && sp.y < this.o.CH) {
        // (while it tells, it is drawn just behind the buddy in depth: the buddy stays whole over it)
        const it = item(); it.z = race.chase.attack === 'tell' && race.ch.z < race.kid.z ? race.kid.z + 0.02 : race.ch.z; it.c = sp.q.c; it.pic = sp.q; it.x = sp.x; it.y = sp.y; it.chaser = true;
        this.chAt = [sp.x + sp.q.ax, Math.max(sp.y, this.headTop() + 8)];
      }
    }
    for (const f of race.fx) {
      const dz = f.z - camZ; const sig = D_S / dz; if (dz <= 1 || sig > SIG_MAX) continue;
      const s = 2 * sig; const it = item(); it.z = f.z; it.fx = f; it.w = Math.max(1, Math.round(s * (f.k || 0.9)));
      it.x = Math.round(half + (f.x - camX) * s); it.y = Math.round(HZ + R * sig) - Math.round(f.y * s);
    }
    out.length = n;
    return out;
  }

  /** A speck (a pad's spark, a well's dust, spray) into the ground's pixels, as fillRect would draw it: false when its colour is not a plain one. Its part above the ground's first row goes in late. */
  speck(it, late) {
    const col = it.fx.color; let px = SPECK.get(col);
    if (px === undefined) { px = /^#[0-9a-f]{6}$/i.test(col) ? pack(C(col)) : null; SPECK.set(col, px); }
    if (px === null) return false;
    const { CW } = this.o; const buf = this.buf; const w = it.w;
    const x0 = Math.max(0, it.x); const x1 = Math.min(CW, it.x + w); const y0 = Math.max(0, it.y - this.G0); const y1 = Math.min(this.rows, it.y + w - this.G0);
    for (let y = y0; y < y1; y += 1) buf.fill(px, y * CW + x0, y * CW + x1);
    if (it.y < this.G0 && x1 > x0) late.push(it);
    return true;
  }

  blit(it) {
    const { CW } = this.o; const rows = this.rows; const buf = this.buf;
    const pic = it.pic; const d = pic.u32 || (pic.u32 = new Uint32Array(pic.pic.d.buffer)); const w = pic.w; const h = pic.h;
    const x0 = it.x; const y0 = it.y - this.G0;
    const xa = Math.max(0, -x0); const xb = Math.min(w, CW - x0); const ya = Math.max(0, -y0); const yb = Math.min(h, rows - y0);
    for (let j = ya; j < yb; j += 1) { const o = (y0 + j) * CW + x0; const s = j * w; for (let i = xa; i < xb; i += 1) { const c = d[s + i]; if (c >>> 24) buf[o + i] = c; } }
  }

  /**
   * Where the chaser is drawn and which picture: { q (the picture), x, y (its top left) } or null.
   * Ahead of the buddy's row it stands on the slope as anything does; behind it (rel < 0) it is drawn
   * from the buddy's row down to below the bottom edge at HOME (its head and shoulders showing), its
   * size from life to HOME_S; at the fright it rears up at twice life size, and it settles.
   */
  chaserSpot(race) {
    const ch = race.ch; const C = race.chase; const K = race.kid; const L = this.P.chaser; const { CW, CH } = this.o;
    if (!ch || !C || C.phase === 'gone') return null;
    const t = race.t; const run = Math.floor(t * (ch.mode === 'tired' ? 4 : 9)) & 1 ? 'run1' : 'run0';
    const rel = ch.z - K.z;
    const kOf = (s) => clamp(sizeK(s), BACK_KS[0], TOP);
    if (ch.mode === 'laugh' || ch.mode === 'flee') {
      // beside the tumbling buddy, turned sideways (today's side frames), and off into the trees
      const pr = this.project(ch.z, ch.x); if (!pr) return null;
      const fr = ch.mode === 'laugh' ? (Math.floor(t * 5) & 1 ? 'cheer1' : 'cheer0') : run;
      const q = L.side[fr][ch.face < 0 ? 1 : 0];
      return { q, x: pr.x - q.ax, y: pr.y - q.ay };
    }
    const home = L.backs.run0[kOf(HOME_S)];
    const homeFoot = CH - shows(home, HOME_SHOW) + home.ay; // (its foot's row at HOME: below the bottom edge)
    let s; let foot;
    if (rel >= 0) { const sig = D_S / (D_S + rel); s = sig; foot = this.HZ + this.R * sig; }
    else { const u = -rel / CHASE.home; s = 1 + (HOME_S - 1) * Math.min(u, 1.6); foot = this.Y_S + (homeFoot - this.Y_S) * u; }
    let fr = ch.mode === 'lunge' ? 'lunge' : ch.mode === 'tired' ? 'tired' : run;
    let k = kOf(s); let q;
    if (fr === 'lunge' && rel < 0) {
      // (the lunge comes up out of the bottom edge: more of it shows from the start)
      const lq = L.backs.lunge[kOf(HOME_S)]; const u = -rel / CHASE.home;
      foot = this.Y_S + (CH - shows(lq, 0.55) + lq.ay - this.Y_S) * u;
    }
    const kb = this.kidBox(race);
    if (C.phase === 'appear' || (C.phase === 'chase' && C.chaseT < 0.3 && !C.attack)) {
      // the fright: it rears up big beside the buddy, out of the bottom edge; then settles to its place
      // behind it. Never higher than the buddy's head, never over it (beside)
      const u = C.phase === 'appear' ? 0 : C.chaseT / 0.3;
      k = Math.round(TOP + (kOf(HOME_S) - TOP) * u); fr = u < 0.5 ? 'rise' : run; q = L.backs[fr][k];
      const show = RISE_SHOW + (HOME_SHOW - RISE_SHOW) * u;
      const b = this.beside(q, show, kb, this.sideFor(race, kb, 'fright', ch.side));
      const hx = Math.round(CW / 2 + (ch.x - this.camX) * 2 * s) - q.ax; const hy = Math.max(CH - shows(q, show), kb[1]);
      const y = Math.round(b.y + (hy - b.y) * u);
      return { q, x: Math.round(b.x + (hx - b.x) * u), y: CH - Math.round((CH - y) * (C.phase === 'appear' ? ch.rise : 1)), s, k };
    }
    q = L.backs[fr][k];
    if (ch.mode === 'tired') {
      // tired: out from behind the buddy to beside it (as at the fright), puffing; then it sinks away
      const b = this.beside(q, TIRED_SHOW, kb, this.sideFor(race, kb, 'tired', Math.sign(ch.x - K.x) || ch.side));
      const v = C.phase === 'tired' ? clamp(C.t / BESIDE_IN, 0, 1) : 1; const e = v * v * (3 - 2 * v);
      const hx = Math.round(CW / 2 + (ch.x - this.camX) * 2 * s) - q.ax; const hy = Math.max(CH - shows(q, HOME_SHOW), kb[1]);
      const y = Math.round(hy + (b.y - hy) * e);
      return { q, x: Math.round(hx + (b.x - hx) * e), y: y + Math.round((1 - ch.rise) * (CH - y)), s, k };
    }
    // (crouched lower while it tells its lunge, so that its lane shows)
    if (rel <= -CHASE.home + 0.5 && C.attack === 'tell') foot = CH - shows(q, TELL_SHOW) + q.ay;
    if (ch.rise < 1) foot += Math.round((1 - ch.rise) * q.h);
    const x = Math.round(CW / 2 + (ch.x - this.camX) * 2 * s);
    return { q, x: x - q.ax, y: Math.round(foot) - q.ay, s, k };
  }

  /** The buddy's box on the screen [x0, y0, x1, y1] (fine px): as drawn across; from its foot up to the top of its head standing (its arms down). */
  kidBox(race) {
    const K = race.kid; const pr = this.project(K.z, K.x, this.camX) || { x: this.o.CW / 2, y: this.Y_S, s: 2, sig: 1 };
    const pic = this.riderPic({ rider: K, pr, kid: true }); const st = this.P.kid.get('straight', LIFE);
    return [Math.min(pr.x - pic.ax, pr.x - st.ax), this.Y_S - st.ay, Math.max(pr.x - pic.ax + pic.w, pr.x - st.ax + st.w), this.Y_S];
  }

  /**
   * Which side of the buddy a big chaser comes up on: the one with more room on the screen along the
   * bottom edge (the boost button takes the right corner; when about even, pref), chosen once for each
   * fright and each tired spell (key) so that it never jumps across.
   */
  sideFor(race, kb, key, pref) {
    const cs = this.chSide; const C = race.chase;
    if (!cs || cs.C !== C || cs.key !== key) {
      const bt = race.kid.gear?.boosts ? boostAt(this.o.CW / 2, this.o.CH / 2) : null; const edge = bt ? 2 * (bt.x - bt.r) : this.o.CW;
      const gap = Math.ceil((kb[2] - kb[0]) / 2); const right = edge - (kb[2] + gap); const left = kb[0] - gap;
      this.chSide = { C, key, side: Math.abs(right - left) < 8 ? (pref < 0 ? -1 : 1) : right > left ? 1 : -1 };
    }
    return this.chSide.side;
  }

  /**
   * Where a big chaser comes up beside the buddy (the fright, tired): { x, y }, its picture's top left.
   * Nothing of it higher on the screen than the top of the buddy's head (kb[1]); on side (-1 left, 1
   * right) with at least half a buddy's width of clear ground between them, never over it. It stays big
   * by being cut off by the bottom edge (and by the screen's side on a narrow screen). q: its picture;
   * show: how much of it would show above the bottom edge; kb: kidBox.
   */
  beside(q, show, kb, side) {
    const { CH } = this.o;
    const y = Math.max(CH - shows(q, show), kb[1]);
    const [ox0, ox1] = drawnCols(q, CH - y);
    const gap = Math.ceil((kb[2] - kb[0]) / 2);
    return { x: side > 0 ? kb[2] + gap - ox0 : kb[0] - gap - ox1 - 1, y };
  }

  /** The tell's lane across the screen rows fy0..fy1 (fine px): [left, right], its dark edge included; null where it is not. */
  laneSpan(race, fy0, fy1) {
    const K = race.kid; const { CW } = this.o; const zTop = K.z + CHASE.past + 14; const zTip = K.z + CHASE.past;
    let a = Infinity; let b = -Infinity;
    for (let i = Math.max(0, Math.floor(fy0 - this.G0)); i <= Math.min(this.rows - 1, Math.ceil(fy1 - this.G0)); i += 1) {
      const z = this.rowZ[i]; if (!(z <= zTop)) continue;
      const sc = this.rowS[i]; const tip = z > zTip ? 1 - (z - zTip) / (zTop - zTip) : 1;
      const cx = CW / 2 + (laneX(race, z) - this.camX) * sc; const hw = CHASE.hw * sc * tip + Math.max(1, Math.round(sc * 1.1));
      a = Math.min(a, cx - hw); b = Math.max(b, cx + hw);
    }
    return a < b ? [a, b] : null;
  }

  /**
   * The lunge's lane on the snow, while it is told (and as the lunge runs up it): from the bottom edge
   * to just past the buddy, in the chaser's colour with a dark edge, chevrons running forward, pulsing
   * faster toward the lunge. And the chaser's shadow: at the fright it creeps in from the bottom edge.
   */
  chaseGround(race) {
    const C = race.chase; const ch = race.ch; const K = race.kid; const P = this.P; const { CW, CH } = this.o;
    const buf = this.buf; const rows = this.rows; const t = race.t;
    const shade = (o, a, b, k) => {
      a = a < 0 ? 0 : a > CW ? CW : a | 0; b = b < 0 ? 0 : b > CW ? CW : b | 0;
      for (let x = o + a; x < o + b; x += 1) { const c = buf[x]; const r0 = c & 255; const g0 = (c >>> 8) & 255; const b0 = (c >>> 16) & 255; buf[x] = (0xff000000 | (((b0 + (SHADOW[2] - b0) * k) | 0) << 16) | (((g0 + (SHADOW[1] - g0) * k) | 0) << 8) | ((r0 + (SHADOW[0] - r0) * k) | 0)) >>> 0; }
    };
    if (C.phase === 'chase' && (C.attack === 'tell' || C.attack === 'dash')) {
      const tell = C.attack === 'tell'; const kT = tell ? C.attackT / C.tell : 1;
      const zTop = K.z + CHASE.past + 14; const zTip = K.z + CHASE.past; // (its far end comes to a point: the way it will shoot)
      // (pulsing: slow at first, quicker toward the lunge; the lunge itself: bright)
      const pulse = tell ? (Math.sin((t - ch.word) * (8 + 26 * kT * kT)) > 0) : true;
      const [base, light, dark, mid] = P.laneCol;
      const fill = pulse ? base : mid;
      for (let i = rows - 1; i >= 0; i -= 1) {
        const z = this.rowZ[i]; if (!(z <= zTop)) break;
        const s = this.rowS[i]; const o = i * CW;
        const tip = z > zTip ? 1 - (z - zTip) / (zTop - zTip) : 1;
        const cx = CW / 2 + (laneX(race, z) - this.camX) * s; const hw = CHASE.hw * s * tip; const e = Math.max(1, Math.round(s * 1.1));
        const a = Math.round(cx - hw); const b = Math.round(cx + hw);
        const a0 = Math.max(0, a - e); const b0 = Math.min(CW, b + e);
        for (let x = a0; x < b0; x += 1) {
          let c;
          if (x < a || x >= b) c = dark;
          else {
            // chevrons pointing forward, running up the lane
            const v = (z - K.z) / 9 - (t - ch.word) * (2 + 4 * kT) + (Math.abs(x + 0.5 - cx) / hw) * 0.55;
            c = ((v % 1) + 1) % 1 < 0.32 ? light : fill;
          }
          buf[o + x] = c;
        }
      }
    }
    // the shadow: at the fright it creeps in from the bottom edge before the chaser rises
    if (C.phase === 'appear' || ch.mode === 'run' || ch.mode === 'lunge' || ch.mode === 'tired') {
      const sp = this.chaserSpot(race); if (!sp) return;
      const cx = sp.x + sp.q.ax; const rx = Math.round(sp.q.w * 0.42);
      let cy; let ry;
      if (C.phase === 'appear') { const g = clamp(C.t / (APPEAR_T * 0.45), 0, 1); cy = CH + 4; ry = Math.round(4 + 20 * g); }
      else { cy = sp.y + sp.q.ay; ry = Math.max(2, Math.round(rx * 0.22)); }
      for (let y = Math.max(this.G0, cy - ry); y < Math.min(CH, cy + ry); y += 1) {
        const v = (y + 0.5 - cy) / ry; const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - v * v)));
        if (hw > 0) shade((y - this.G0) * CW, cx - hw, cx + hw, 0.34);
      }
    }
  }

  riderPic(it) {
    const p = it.rider; const P = this.P;
    const pose = p.done ? 'straight' : p.pose;
    if (pose === 'scared') return it.kid && P.scared ? P.scared : P.kid.get('straight', LIFE);
    return it.kid ? P.kid.get(pose, LIFE) : P.vis.get(pose, sizeK(it.pr.sig));
  }

  /** Where a rider's picture lies on the canvas: [x0, y0, x1, y1]. */
  riderBox(it) {
    const pic = this.riderPic(it); if (!pic) return null;
    const x = it.pr.x - pic.ax; const y = it.pr.y - pic.ay - this.liftOf(it.rider, it.pr, pic.ay);
    return [x, y, x + pic.w, y + pic.h];
  }

  /** (fine px) A buddy's head is never drawn above this row: just under the HUD's top bar (lower on the upright phone). */
  headTop() { return Math.ceil(2 * barFloor(this.o.CW / 2)) + 2; }

  /**
   * How high a rider is drawn over its foot (fine px; ay: its picture's height over the foot): its
   * lift, but its head never higher than just under the HUD's top bar. A high flight (over the trees,
   * the moon's big air) eases in under it; its shadow and where it lands stay true.
   */
  liftOf(p, pr, ay) {
    const raw = Math.round((p.lift || 0) * pr.s); if (raw <= 0) return raw;
    const room = pr.y - ay - this.headTop(); if (room <= 0) return 0;
    const knee = room * 0.6; if (raw <= knee) return raw;
    return Math.min(room, Math.round(knee + (room - knee) * (1 - Math.exp(-(raw - knee) / (room - knee)))));
  }

  drawRider(ctx, it) {
    const p = it.rider; const pr = it.pr;
    const pic = this.riderPic(it);
    if (!pic) return;
    const lift = this.liftOf(p, pr, pic.ay);
    // its shadow: a soft-dark oval on what is under it (the snow, or the ramp), staying down when it
    // jumps, smaller the higher it flies
    const above = Math.max(0, (p.lift || 0) - (p.ground || 0));
    const f = 1 - Math.min(0.5, above / 24);
    const sy = pr.y - Math.round((p.ground || 0) * pr.s);
    const oval = (w, h, col) => {
      const sw = Math.max(1, Math.round(pr.s * w * f)); const sh = Math.max(1, Math.round(pr.s * h * f));
      ctx.fillStyle = col;
      for (let r = -sh; r < sh; r += 1) { const hw = Math.round(sw * Math.sqrt(1 - ((r + 0.5) / sh) ** 2)); if (hw > 0) ctx.fillRect(pr.x - hw, sy + r, hw * 2, 1); }
    };
    const sea = this.P.sea;
    oval(8, 1.9, sea ? 'rgba(70,45,10,0.26)' : 'rgba(40,60,120,0.26)');
    oval(5.5, 1.2, sea ? 'rgba(60,35,5,0.36)' : 'rgba(30,40,90,0.36)');
    const tr = p.trick;
    if (tr) {
      // a trick: a sparkle trail, and a backflip squashes the picture and turns it upside down (the front half)
      const u = Math.max(1, Math.round(pr.s));
      ctx.fillStyle = '#ffe066';
      for (let i = 0; i < 4; i += 1) { const a = tr.u * 9 + i * 1.6; ctx.fillRect(pr.x + Math.round(Math.cos(a) * pic.w * 0.6), pr.y - pic.ay - lift + Math.round(pic.h * (0.3 + 0.12 * i)), u, u); }
    }
    if (tr?.kind === 'flip') {
      const c = Math.cos(tr.u * Math.PI * 2); const sy = Math.sign(c || 1) * [0.25, 0.5, 0.75, 1][Math.min(3, Math.floor(Math.abs(c) * 4))];
      const cy = pr.y - lift - pic.ay + pic.h / 2;
      ctx.save(); ctx.translate(0, cy); ctx.scale(1, sy); ctx.drawImage(pic.c, pr.x - pic.ax, -pic.h / 2); ctx.restore();
    } else ctx.drawImage(pic.c, pr.x - pic.ax, pr.y - pic.ay - lift);
    // the visitor knows a shortcut and heads for it: a "!" over its head (follow it in); not when it
    // is behind you
    const race = this.race; const sec = p.called ? race.S.sections[p.called - 1] : null;
    if (!it.kid && sec && !p.lane && p.z < sec.z0 + 30 * race.F && p.z > race.kid.z + 4) {
      const u = Math.max(1, Math.round(pr.s * 0.9)); const x = pr.x - 2 * u; const y = pr.y - pic.ay - lift - 12 * u;
      ctx.fillStyle = '#1b1430'; ctx.fillRect(x, y, 4 * u, 10 * u);
      ctx.fillStyle = '#ffd43b'; ctx.fillRect(x + u, y + u, 2 * u, 5 * u); ctx.fillRect(x + u, y + 7 * u, 2 * u, 2 * u);
    }
  }
}

/** 'wayin-fox-den:0' -> ['wayin-fox-den', 0] */
function splitKey(k) { const i = k.lastIndexOf(':'); return [k.slice(0, i), Number(k.slice(i + 1))]; }
