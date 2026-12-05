// The moving things of Under the Sea (maplife.js runs them): reef fish in schools, in twos and
// alone, and a shark that now and then chases one off.
//
// The fish are the fishing game's own pictures (fishart.js) at map size, one picture pixel to one
// map pixel, and the kinds the kids catch at this map's fishing spot swim here too: the blue tang
// on the map is the blue tang on the line. Little ones come in schools, the middle ones in twos
// and threes, the big ones alone; a buddy is 24 pixels, so a school fish is about a third of it
// and a parrotfish most of it.

import { fishPic } from './fishart.js';
import { lookFor } from './fishing.js';
import { lostCanvas, mix, hexRgb } from './pixelkit.js';
import { draw, partyAt, sprite, BANG2 } from './maplife.js';

const SEA = 'bg-ocean';
const INK = '#1b1430';
const rand = (a, b) => a + Math.random() * (b - a);
const whole = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/**
 * The reef's fish. spot: a kind at this map's fishing spot (its look comes from there); look: a
 * look of the map's own. len: body length in map pixels; n: how many swim together; speed: map
 * pixels a frame; odds: how often the kind comes by; prey: the shark may pick it to chase.
 */
export const REEF = {
  chromis: { look: { depth: 0.42, back: '#0ca678', side: '#63e6be', belly: '#e6fcf5', fin: '#0ca678' }, len: [8, 10], n: [5, 8], speed: [1, 1.3], odds: 22 },
  damsel: { look: { depth: 0.5, back: '#3b5bdb', side: '#748ffc', belly: '#ffd43b', fin: '#ffd43b' }, len: [8, 10], n: [4, 6], speed: [1, 1.3], odds: 14 },
  tang: { spot: 'bluegill', len: [10, 13], n: [2, 4], speed: [0.9, 1.3], odds: 16, prey: true },
  yellow: { look: { depth: 0.6, back: '#f5b800', side: '#ffe066', belly: '#fff3bf', fin: '#f5b800', tail: 'fan' }, len: [11, 13], n: [2, 3], speed: [0.9, 1.2], odds: 12, prey: true },
  clown: { look: { depth: 0.46, back: '#e8590c', side: '#ff922b', belly: '#ffa94d', fin: '#e8590c', mark: 'bars', bar: '#ffffff', tail: 'fan' }, len: [12, 14], n: [2, 2], speed: [0.9, 1.2], odds: 12, prey: true },
  butterfly: { look: { shape: 'angel', depth: 0.7, back: '#f5b800', side: '#fff3bf', belly: '#ffffff', fin: '#f5b800', mark: 'bars', bar: '#1b1430' }, len: [11, 13], n: [2, 2], speed: [0.8, 1.1], odds: 8, prey: true },
  parrot: { spot: 'smallmouth', len: [17, 21], n: [1, 1], speed: [0.7, 1], odds: 8 },
  angel: { spot: 'largemouth', len: [10, 13], n: [1, 2], speed: [0.7, 1], odds: 8 },
  sword: { spot: 'special', len: [34, 38], n: [1, 1], speed: [2.2, 2.6], odds: 2 },
};
const KINDS = Object.keys(REEF);
const ODDS = KINDS.reduce((a, k) => a + REEF[k].odds, 0);
const PREY = KINDS.filter((k) => REEF[k].prey);
/** A kind for the next fish to come by, by its odds (r: a chance, 0..1). */
export function kindFor(r) {
  let at = r * ODDS;
  for (const k of KINDS) { at -= REEF[k].odds; if (at < 0) return k; }
  return KINDS[0];
}
const lookOf = (kind) => REEF[kind].look || lookFor(SEA, REEF[kind].spot).look;

// ---------- pictures ----------

/** A picture kept in memory, not on the GPU: the tablet can wipe GPU canvases (pixelkit.js lostCanvas). */
function mem(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  return [c, g];
}
const kept = new Map();
/** Fish up to this long get a soft outline (see fishFrames). */
const SMALL = 10;
/**
 * A fish's pictures: swim[facing][beat] (facing 0 left, 1 right; beat 1 has the tail fin swung
 * toward us, so it shows narrower), cut to what is drawn; eye: where its eye is in the
 * left-facing picture.
 */
export function fishFrames(kind, len) {
  const key = `${kind}|${len}`;
  const old = kept.get(key);
  if (old && !lostCanvas(old.swim[0][0])) return old;
  const pic = fishPic(lookOf(kind), len, 1); // faces left, with a margin all round
  const d = pic.getContext('2d').getImageData(0, 0, pic.width, pic.height).data;
  let x0 = pic.width; let y0 = pic.height; let x1 = 0; let y1 = 0;
  for (let y = 0; y < pic.height; y += 1) for (let x = 0; x < pic.width; x += 1) if (d[(y * pic.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1; const h = y1 - y0 + 1;
  const [src, sg] = mem(w, h);
  sg.drawImage(pic, -x0, -y0);
  if (len <= SMALL) {
    // a school fish is only a few pixels: an ink outline would leave little of its color, so its
    // outline takes a dark shade of its own back instead
    const im = sg.getImageData(0, 0, w, h); const p = im.data;
    const ink = hexRgb(INK); const edge = hexRgb(mix(lookOf(kind).back, INK, 0.45));
    const clear = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !p[(y * w + x) * 4 + 3];
    const marks = [];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (p[i + 3] && p[i] === ink[0] && p[i + 1] === ink[1] && p[i + 2] === ink[2] && (clear(x - 1, y) || clear(x + 1, y) || clear(x, y - 1) || clear(x, y + 1))) marks.push(i);
    }
    for (const i of marks) { p[i] = edge[0]; p[i + 1] = edge[1]; p[i + 2] = edge[2]; }
    sg.putImageData(im, 0, 0);
  }
  const tail = Math.max(2, Math.min(w - 2, pic.tail - x0)); const tw = w - tail;
  const swim = [0, 1].map((facing) => [0, 1].map((beat) => {
    const [c, g] = mem(w, h);
    if (facing) { g.translate(w, 0); g.scale(-1, 1); }
    g.drawImage(src, 0, 0, tail, h, 0, 0, tail, h);
    g.drawImage(src, tail, 0, tw, h, tail, 0, beat ? Math.max(2, Math.round(tw * 0.6)) : tw, h);
    return c;
  }));
  const made = { swim, w, h, eye: [pic.eye[0] - x0, pic.eye[1] - y0] };
  kept.set(key, made);
  return made;
}

// A fish that has just seen the shark: a huge eye looking back (drawn over its own), sweat, "!!".
const EEK_EYE = ['.KK.', 'KwwK', 'KwKK', 'KwwK', '.KK.'];
const EEK_PAL = { w: '#ffffff', K: INK };
/** Rows of letters straight onto the map at (x, y), with no dancing: for what is drawn over a fish. */
function stamp(ctx, x, y, rows, pal, flip) {
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i += 1) { const c = pal[r[i]]; if (c) { ctx.fillStyle = c; ctx.fillRect(x + (flip ? r.length - 1 - i : i), y + j, 1, 1); } } });
}

// The shark faces right: T S D its back from the light down, W w its belly, s f fins, g gills,
// e eye, b its grumpy brow, t teeth, r R the mouth.
const SHARK_ROWS = [
  '.....................s',
  '....................ss',
  '...................sssf',
  's.................ssssf',
  'ss...............TTTTTTTTT',
  'sss...........TTTTTTTTTTTTTTTTT',
  '.sss.......TTTTTTTTTTTTTTTTTTTTTTT',
  '..sss....SSSSSSSSSSSSSSSSSSSSSSSSb',
  '...ssSSSSSSSSSSSSSSSSSSSSSSSSSSSSSbbSS',
  '...ssSSSSSSSSSSSSSSSSSSSgSgSgSSSSSeKSSSS',
  '...sfDDDDDDDDDDDDDDDDDDDgDgDgDDDDDDDDDDDD',
  '..sff.DDDWWWWWWWWWWWWWWWWWWWWWWWWKKKKKKWW',
  '.sff....WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW',
  'sff........wwwwwWsssWWWWWWWWWWWWWwww',
  'f...............wwfssswwwwwwwww',
  '...................fss',
];
const SHARK_BITE = [
  '..sff.DDDWWWWWWWWWWWWWWWWWWWWWWWKtKtKtKtW',
  '.sff....WWWWWWWWWWWWWWWWWWWWWWWWrrrrrrrr',
  'sff........wwwwwWsssWWWWWWWWWWWWRRRRRRR',
  'f...............wwfssswwwwwwwwwwWtWtWtK',
  '...................fss...........wwwww',
];
const SHARK_PAL = { T: '#91a7ff', S: '#748ffc', D: '#5c7cfa', s: '#5c7cfa', f: '#4263eb', g: '#4263eb', W: '#edf2ff', w: '#c5d0f5', e: '#ffffff', b: '#2a1838', t: '#ffffff', r: '#c92a2a', R: '#7a1424' };
let art = null;
/** The letter pictures, outlined on first use (by then maplife.js, which runs this file, is ready). */
function letters() {
  art = art || { shark: [sprite(SHARK_ROWS), sprite([...SHARK_ROWS.slice(0, 11), ...SHARK_BITE])], sweat: sprite(['.w', 'www', 'www', '.w']) };
  return art;
}
export const SHARK_W = SHARK_ROWS.reduce((a, r) => Math.max(a, r.length), 0) + 2;

// ---------- the life ----------

/** Fish swim across now and then, in little schools. Now and then a shark chases one off. */
const SEES = 34; // how near the shark is when its fish sees it
const SHARK_SPEED = 1.7; // a step, before the chase is on

export function seaLife(m) {
  const fish = [];
  let next = 600;
  let nextChase = 4000;
  let chase = null; // { prey, shark: { x, y, speed, dir } }
  const one = (kind, len, more) => ({ kind, len, w: len + 2, phase: Math.random() * 6, ...more });
  return {
    step(t, view) {
      if (t > next) {
        next = t + rand(2600, 6000);
        const dir = Math.random() < 0.5 ? 1 : -1;
        const kind = kindFor(Math.random());
        const K = REEF[kind];
        const n = whole(...K.n);
        const speed = rand(...K.speed);
        const y = rand(view.top + 10, view.bottom - 15);
        let back = 0; // how far behind the leader the next one swims
        for (let i = 0; i < n; i += 1) {
          const len = whole(...K.len);
          // a school keeps its shape: one speed for all, each a little behind and to a side of the one before
          const x = dir > 0 ? -len - 4 - back : m.aw + 4 + back;
          fish.push(one(kind, len, { x, y: y + (i ? (i % 2 ? 1 : -1) * rand(3, 5 + n) : 0), dir, speed }));
          back += len * rand(0.5, 1.1) + 2;
        }
      }
      if (!chase && t > nextChase) {
        // a lone fish swims in at the edge of what the kid can see, and a shark comes along behind it,
        // far enough back that the fish sees it a third of the way across the screen (not off it)
        const dir = Math.random() < 0.5 ? 1 : -1;
        const y = rand(view.top + 20, Math.max(view.top + 21, view.bottom - 40));
        const kind = PREY[Math.floor(Math.random() * PREY.length)];
        const len = REEF[kind].len[1];
        const left = Math.max(0, view.left ?? 0);
        const right = Math.min(m.aw, view.right ?? m.aw);
        const prey = one(kind, len, { x: dir > 0 ? left - len - 2 : right, y, base: y, dir, speed: 1, phase: 0, fright: 0, scared: false });
        fish.push(prey);
        const swim = Math.max(40, Math.min(120, (right - left) * 0.3 + len)); // steps before the fright
        const gap = SEES + swim * (SHARK_SPEED - prey.speed);
        chase = { prey, shark: { x: dir > 0 ? prey.x - gap - SHARK_W : prey.x + prey.w + gap, y: y - 8, dir, speed: SHARK_SPEED } };
      }
      if (chase) {
        const { prey, shark: s } = chase;
        const gap = s.dir > 0 ? prey.x - (s.x + SHARK_W) : s.x - (prey.x + prey.w);
        if (!prey.scared && gap < SEES) { prey.scared = true; prey.fright = 9; } // eek!
        if (prey.scared) {
          if (prey.fright > 0) { prey.fright -= 1; prey.speed = 0; } else prey.speed = Math.min(3.4, prey.speed + 0.5);
          prey.zig = (prey.zig || 0) + 1;
          prey.y = prey.base + Math.sin(prey.zig / 2.2) * 6;
          s.speed = Math.min(3, s.speed + 0.08);
        }
        s.x += s.dir * s.speed;
        s.y += Math.max(-1, Math.min(1, prey.y - 8 - s.y));
        chase.chomp = gap < 16;
        if ((s.dir > 0 && s.x > m.aw + 20) || (s.dir < 0 && s.x < -SHARK_W - 20)) { chase = null; nextChase = t + rand(15000, 25000); }
      }
      for (const f of fish) { f.x += f.dir * f.speed; f.phase += f.scared ? 0.8 : 0.25; }
      for (let i = fish.length - 1; i >= 0; i -= 1) if (fish[i].x < -120 || fish[i].x > m.aw + 120) fish.splice(i, 1);
    },
    draw(ctx, frame) {
      // the frightened fish last, so that no passing school hides its "!!"
      for (const f of [...fish.filter((k) => !k.scared), ...fish.filter((k) => k.scared)]) {
        const F = fishFrames(f.kind, f.len);
        const right = f.dir > 0 ? 1 : 0;
        const beat = (frame + Math.round(f.phase)) % (f.scared ? 2 : 4) < (f.scared ? 1 : 2) ? 0 : 1;
        if (!f.scared) {
          const [x, y] = partyAt(ctx, f.x, f.y + Math.round(Math.sin(f.phase) * 1.5), F.w, F.h);
          ctx.drawImage(F.swim[right][beat], x, y);
          continue;
        }
        // shaking with fright, its eye huge, with sweat drops flying and a "!!"
        const jx = f.fright > 0 ? (frame % 2 ? 1 : -1) : 0;
        const jy = f.fright > 0 ? -2 : 0;
        const [x, y] = partyAt(ctx, f.x + jx, f.y + jy, F.w, F.h);
        ctx.drawImage(F.swim[right][beat], x, y);
        stamp(ctx, x + (right ? F.w - 1 - F.eye[0] - 2 : F.eye[0] - 1), y + F.eye[1] - 2, EEK_EYE, EEK_PAL, Boolean(right));
        const { sweat } = letters();
        const back = f.dir > 0 ? f.x - 2 : f.x + F.w - 3;
        if (frame % 4 < 3) draw(ctx, back - f.dir * (frame % 4), f.y - 4 + jy - (frame % 4), sweat, { w: '#a5d8ff' });
        if (frame % 4 < 3) draw(ctx, back + 4 - f.dir * (frame % 3), f.y + F.h - 1 + (frame % 3), sweat, { w: '#a5d8ff' });
        if (f.fright > 0 || frame % 6 < 4) draw(ctx, f.x + F.w / 2 - 2, f.y - 9 + jy, BANG2, { y: '#ffe066' });
      }
      if (chase) {
        const { shark: s } = chase;
        const bite = chase.chomp && frame % 4 < 2;
        draw(ctx, s.x, s.y + Math.round(Math.sin(frame / 3)), letters().shark[bite ? 1 : 0], SHARK_PAL, s.dir < 0);
      }
    },
    /** Who is about (for tests): the fish, and the shark when it is hunting. */
    about: () => ({ fish: fish.map((f) => ({ kind: f.kind, len: f.len, x: f.x, y: f.y, dir: f.dir, speed: f.speed, scared: Boolean(f.scared) })), shark: chase ? { x: chase.shark.x, y: chase.shark.y, dir: chase.shark.dir, chomp: Boolean(chase.chomp) } : null }),
  };
}
