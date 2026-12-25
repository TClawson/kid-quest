// The hill games' pictures (the sled hill, js/sledding.js; the bike hill, js/bike.js): what is
// behind the hill. Painted once for a run, in fine pixels (FZ for each game pixel).
//
//   the sky        the map's sky and far land, the ones its fishing lake and its fields have
//                  (js/lakelooks.js, through js/fieldart.js), with clouds that drift. It hardly
//                  moves as the hill goes by: it is a long way off.
//   the next hill  woods, dunes, a reef...: each hill's own, in the season's colors, its foot
//                  lost in the haze. It joins itself, so it goes by for as long as the ride.
//
// The hill itself, what grows on it and who rides it are drawn by the games, on top.
import { h2, bayer, rng, clamp, rgbHex } from './pixelkit.js';
import { C, mixc, lit, pal, fade, Pic, art, orb, cloudPic, woodedHills, softHills, stoneAt, crownTree, pineTree, palmTree, bareTree, steps, dith, reeds, saguaro, lollipop, crystal } from './lakekit.js';
import { coralAt, tower, GREENS, PALM, SPRUCE, JUNGLE, DISH, SHELL, STARFISH, seedOf } from './lakelooks.js';
import { FZ, PAR, paintBack, drawSky, easeCam } from './fieldart.js';
import { loopNoise } from './fieldground.js';
import { PR } from './pirateart.js';

/** How much of the hill's way the sky moves, and the next hill. */
export const SKY_PAR = 0.04; export const NEAR_PAR = 0.3;
/** Where the far land stands: this share of the view's height, from the top. */
const HORIZON = 0.5;
/** How far the sky can slide in all, in game pixels (it slows as it nears the end: easeCam). */
const SKY_REACH = 320;
/** The next hill's picture: NP fine pixels wide (then it comes round again), NH tall; its top is never lower than row CREST. */
const NP = 1536; const NH = 150; const CREST = 66;
/** Rows of sea (Sunset Dunes) or fjord (Glacier Run) at the foot of the far land, in fine pixels. */
const WATER = { 'bg-sunset': 26, 'bg-fjord': 26, 'bg-keys': 26, 'bg-pirate': 26 };

const WHITE = [255, 255, 255];
const BARK = pal('#8a5a34', '#5a3a22');

// ---------- the next hill over ----------
// K: { p: the picture, N: a noise that comes round with the picture, seed, season, winter, low:
// the sky's color at its foot }. Each look paints three ridges, one in front of the other
// (ridges), and stands things along them (stand); it returns the colors of the nearest.

/**
 * Three ridges, the farther the paler: `kind` woods (a bumpy line of tree tops) or soft (bare
 * slopes). o.on: [fn(cols), fn(cols), fn(cols)] stand things on each ridge once it is painted;
 * o.each(i) is for what all three have.
 */
function ridges(K, kind, cols, o = {}) {
  const { N } = K; const pale = o.pale ?? 0.34; const scale = o.scale ?? 170; const all = K.p;
  const tones = [o.back || fade(cols, K.low, pale), o.mid || fade(cols, K.low, pale * 0.45), cols];
  [[CREST - 24, CREST, 1], [CREST - 8, CREST + 12, 0.62], [CREST + 20, CREST + 40, 0.8]].forEach(([hi, lo, k], i) => {
    // (each ridge on a picture of its own first, so what stands on it stands on its top line and not on a tree behind)
    const p = new Pic(NP, NH); const amp = NH - hi; const low = (NH - lo) / amp; const seed = K.seed + i * 7;
    if (kind === 'woods') woodedHills(p, NH, { amp, low, scale: scale * k, seed, cols: tones[i], bump: o.bump ?? 3, N, P: NP });
    else softHills(p, NH, { amp, low, scale: scale * k, seed, cols: tones[i], N });
    K.p = p; K.top = new Int16Array(NP);
    for (let x = 0; x < NP; x += 1) { let y = 0; while (y < NH && !p.on(x, y)) y += 1; K.top[x] = y; }
    o.on?.[i]?.(tones[i]);
    o.each?.(i);
    all.stamp(p, 0, 0);
  });
  K.p = all;
  return cols;
}

/** The top row of the ridge being painted at column x (the picture comes round). */
const topOf = (K, x) => K.top[((Math.round(x) % NP) + NP) % NP];

/** Stands a little picture on the hill with its foot's middle at x, sunk `sink` rows into it. */
function stand(K, pic, x, sink = 2, flip = false) {
  const { p } = K; const y = topOf(K, x) + sink - pic.h; const x0 = Math.round(x - pic.w / 2);
  p.stamp(pic, x0, y, flip);
  if (x0 < 0) p.stamp(pic, x0 + NP, y, flip); else if (x0 + pic.w > NP) p.stamp(pic, x0 - NP, y, flip);
}

/** fn(x, r) at places along the hill, about `gap` apart (the last one clear of the first). */
function along(K, gap, fn, seed = 1) {
  const r = rng(K.seed * 31 + seed);
  for (let x = Math.floor(r() * gap); x < NP - gap * 0.4; x += Math.round(gap * (0.55 + r() * 0.9))) fn(x, r);
}

/** Firs in a stand: n of them about x, each w x h or so. */
function firs(K, x, n, P, size, snow, r) {
  for (let i = 0; i < n; i += 1) { const w = size[0] + Math.floor(r() * 4); const h = size[1] + Math.floor(r() * size[2]); stand(K, pineTree(w, h, seedOf(r), P, { snow }), x + i * (4 + Math.floor(r() * 4)) + Math.floor(r() * 3), 2 + Math.floor(r() * 2)); }
}

/** Specks of a color scattered on the slope below the top (flowers, sprinkles, gold dust). */
function specks(K, cols, share, seed, deep = 34) {
  const { p } = K;
  for (let x = 0; x < NP; x += 1) { if (h2(x, 1, seed) > share) continue; const y = topOf(K, x) + 3 + Math.floor(h2(x, 2, seed) * deep); p.set(x, y, cols[Math.floor(h2(x, 3, seed) * cols.length)]); }
}

const WOODS = {
  summer: pal('#8ed06a', '#5cae58', '#44964e', '#347e46'),
  autumn: pal('#ffd27a', '#f0a53c', '#d07a26', '#a85a22'),
  winter: pal('#ffffff', '#e6eef8', '#b8c8dc', '#8a9cb8'),
};
const woodsOf = (K, summer = WOODS.summer) => (K.winter ? WOODS.winter : K.season === 'autumn' ? WOODS.autumn : summer);
/** Firs for a wood, paler by k: stands of n[0] to n[0] + n[1], about `gap` apart. */
const firStands = (K, gap, n, size, k, seed, leaf = SPRUCE, trunk = BARK) => () => {
  const P = { leaf: fade(K.winter ? fade(leaf, '#8a9cb8', 0.15) : leaf, K.low, k), trunk: fade(trunk, K.low, k) };
  along(K, gap, (x, r) => firs(K, x, n[0] + Math.floor(r() * n[1]), P, size, K.snowy, r), seed);
};
/** A boulder sitting on the hill's top. */
const boulder = (K, x, rx, tones) => stoneAt(K.p, clamp(x, 14, NP - 14), topOf(K, x) + 1, rx, rx * 0.72, tones, x);

const NEAR = {
  // Pinecone Hill: woods, with firs standing out of them
  'bg-meadow'(K) {
    const red = (gap, seed) => () => { if (K.season === 'autumn') along(K, gap, (x, r) => { const w = 11 + Math.floor(r() * 7); stand(K, crownTree(w, w, seedOf(r), { leaf: pal('#ffb060', '#f0803c', '#d9480f', '#b03a12', '#8a2c10'), trunk: BARK }, { crown: 1, trunk: 0 }), x, 5); }, seed); };
    return ridges(K, 'woods', woodsOf(K), { on: [
      firStands(K, 120, [2, 4], [8, 13, 8], 0.32, 2),
      () => { firStands(K, 170, [1, 3], [9, 16, 10], 0.14, 3)(); red(110, 5)(); },
      () => { firStands(K, 230, [1, 3], [11, 20, 12], 0, 4)(); red(130, 6)(); },
    ] });
  },
  // Castle Hill: the royal woods, a watchtower looking out over them
  'bg-castle'(K) {
    const st = fade(pal('#e4e8f0', '#c2c8d4', '#989eb0', '#6c7288'), K.low, 0.2); const roof = K.winter ? pal('#ffffff', '#e4ecf8', '#c0cce0') : pal('#9a7af0', '#7048e8', '#4c2cb0');
    return ridges(K, 'woods', woodsOf(K, pal('#86c870', '#58a45c', '#3f8c52', '#2f7448')), { on: [
      () => { const x = Math.round(NP * 0.37); tower(K.p, x, topOf(K, x + 6) + 4, 13, 30, st, roof, { windows: [[5, 22, 1], [5, 12, 0]], flag: '#e64980' }); firStands(K, 260, [1, 2], [8, 13, 8], 0.32, 2)(); },
      firStands(K, 210, [1, 3], [9, 16, 10], 0.14, 3),
      firStands(K, 280, [1, 2], [11, 20, 12], 0, 4),
    ] });
  },
  // Sunset Dunes: more dunes, palms on their tops, grass in tufts
  'bg-sunset'(K) {
    const palms = (gap, size, k, seed) => () => { const P = { leaf: fade(fade(PALM, '#ff9a4a', 0.22), K.low, k), trunk: fade(pal('#b8865a', '#7a5438'), K.low, k) }; along(K, gap, (x, r) => { const n = 1 + Math.floor(r() * 2.4); for (let i = 0; i < n; i += 1) { const h = size + Math.floor(r() * size * 0.5); stand(K, palmTree(Math.round(h * 0.95), h, seedOf(r), P, (r() - 0.5) * 0.6), x + i * Math.round(size * 0.45), 1); } }, seed); };
    const grass = (seed) => () => along(K, 40, (x, r) => { for (let i = -2; i <= 2; i += 1) { const y = topOf(K, x + i * 2); const n = 4 - Math.abs(i) + Math.floor(r() * 2); for (let k = 0; k < n; k += 1) K.p.set(x + i * 2 + (k > 2 ? Math.sign(i) : 0), y - k, k % 2 ? C('#b0b460') : C('#84944c')); } }, seed);
    return ridges(K, 'soft', pal('#ffe6b0', '#f6c680', '#e2a45e', '#c2804c'), { pale: 0.3, on: [palms(330, 20, 0.3, 2), () => { palms(380, 26, 0.12, 3)(); grass(5)(); }, () => { palms(420, 34, 0, 4)(); grass(6)(); }] });
  },
  // Reef Slope: ridges of rock in the blue, coral and kelp growing on them
  'bg-ocean'(K) {
    const kelp = pal('#63d2a0', '#2f9e6a', '#1c7a5a');
    const grow = (gap, tall, seed) => (cols) => {
      const tn = [mixc(kelp[0], cols[2], 0.3), mixc(kelp[1], cols[2], 0.3), mixc(kelp[2], cols[2], 0.3)];
      along(K, gap, (x, r) => { // kelp swaying up from the rock
        const h = tall + Math.floor(r() * tall * 1.6); const ph = r() * 6; const y0 = topOf(K, x) + 2;
        for (let k = 0; k < h; k += 1) { const sx = x + Math.round(Math.sin(k * 0.22 + ph) * 2.2 * (k / h + 0.3)); K.p.set(sx, y0 - k, k % 6 < 3 ? tn[1] : tn[2]); K.p.set(sx + 1, y0 - k, tn[2]); if (k % 5 === 2 && k > 3) { const d = (k / 5) % 2 < 1 ? -1 : 1; K.p.set(sx + d * 2 + (d < 0 ? 0 : 1), y0 - k, tn[0]); K.p.set(sx + d * 3 + (d < 0 ? 0 : 1), y0 - k - 1, tn[0]); } }
      }, seed);
      along(K, gap * 1.3, (x, r) => { const cx = clamp(x, 16, NP - 16); coralAt(K.p, cx, topOf(K, cx) + 1, r); }, seed + 9);
    };
    return ridges(K, 'soft', pal('#8ccce8', '#4f98c8', '#3676aa', '#24568e'), { pale: 0.5, on: [grow(60, 10, 2), grow(52, 13, 3), grow(46, 16, 4)] });
  },
  // Cinder Cone: black rock the fire's light catches, trees the ash has killed
  'bg-volcano'(K) {
    const dead = (gap, size, k, seed) => () => {
      along(K, gap, (x, r) => { const w = size + Math.floor(r() * 8); stand(K, bareTree(w, w + 6, seedOf(r), fade(pal('#5a4440', '#1e1416'), K.low, k), { depth: 3 }), x, 1); }, seed);
      along(K, gap * 0.8, (x, r) => boulder(K, x, 3 + r() * (size * 0.4), fade(pal('#6a4a40', '#3e2c2a', '#1e1416'), K.low, k)), seed + 9);
    };
    return ridges(K, 'soft', pal('#a85c38', '#5a3a30', '#3e2a28', '#281a1c'), { pale: 0.3, scale: 130, on: [dead(190, 10, 0.3, 2), dead(170, 13, 0.12, 3), dead(210, 17, 0, 4)] });
  },
  // Mudslide Gully: the roof of the forest, a few giants standing over it
  'bg-rainforest'(K) {
    const bark = pal('#7a5a3a', '#4a3424');
    const giants = (gap, size, seed) => (cols) => along(K, gap, (x, r) => { const w = size + Math.floor(r() * size * 0.45); const h = Math.round(size * 1.5 + r() * size * 0.6); const far = cols !== JUNGLE4; stand(K, crownTree(w, h, seedOf(r), { leaf: far ? [lit(cols[0], 0.2), cols[0], cols[1], cols[2], cols[3]] : JUNGLE, trunk: far ? [mixc(bark[0], cols[1], 0.5), mixc(bark[1], cols[2], 0.5)] : bark }, { crown: 0.5, trunk: 0.09 }), x, 5); }, seed);
    return ridges(K, 'woods', JUNGLE4, { pale: 0.5, bump: 5, scale: 150, on: [giants(210, 20, 2), giants(250, 24, 3), giants(290, 30, 4)], each: (i) => specks(K, pal('#ff6b6b', '#f783ac', '#ffd43b'), 0.004 + i * 0.005, 9 + i, 14) }); // (flowers in the leaves)
  },
  // Glacier Run: snow lying deep and blue in the shade, spruce in stands
  'bg-fjord'(K) {
    const snow = pal('#f6fafe', '#dce8f4', '#c0d2e6', '#a2b8d4'); const trunk = pal('#5a4634', '#3a2c22');
    const leaf = K.winter ? fade(SPRUCE, '#1c2c54', 0.3) : SPRUCE;
    return ridges(K, 'soft', K.winter ? fade(snow, '#5c5c9c', 0.34) : snow, { pale: 0.3, on: [
      firStands(K, 130, [3, 5], [8, 13, 9], 0.3, 2, leaf, trunk), firStands(K, 180, [2, 4], [9, 16, 12], 0.12, 3, leaf, trunk), firStands(K, 240, [2, 3], [11, 20, 14], 0, 4, leaf, trunk),
    ] });
  },
  // Red Rock Dunes: red sand, saguaros and sagebrush
  'bg-west'(K) {
    const grows = (gap, size, k, seed) => () => {
      const cactus = fade(pal('#8cc078', '#4c9458', '#2e6c44'), K.low, k); const sage = fade(pal('#d8d4a8', '#b4b488', '#909468', '#6c744c', '#4c5434'), K.low, k);
      along(K, gap, (x, r) => { const h = size + Math.floor(r() * size * 0.8); stand(K, saguaro(h, seedOf(r), cactus, r() < 0.4 ? C('#fff3bf') : null), x, 1); }, seed);
      along(K, gap * 0.45, (x, r) => { const w = Math.round(size * 0.6) + Math.floor(r() * 6); stand(K, crownTree(w, Math.max(5, Math.round(w * 0.55)), seedOf(r), { leaf: sage, trunk: BARK }, { crown: 1, trunk: 0 }), x, 2); }, seed + 9);
      along(K, gap * 1.6, (x, r) => boulder(K, x, 4 + r() * size * 0.35, fade(pal('#f0aa78', '#c4663c', '#8e4228'), K.low, k)), seed + 19);
    };
    return ridges(K, 'soft', pal('#f4b890', '#dc8c64', '#c06c4c', '#9a503e'), { pale: 0.36, on: [grows(190, 11, 0.32, 2), grows(170, 14, 0.14, 3), grows(210, 18, 0, 4)] });
  },
  // Slickrock Slide: Zion's walls, cream over red, standing over a green valley of cottonwoods and ponderosas
  'bg-zion'(K) {
    const wood = K.season === 'autumn' ? pal('#f0dc80', '#ccb452', '#96944c', '#647844') : woodsOf(K, pal('#b4d06a', '#84b054', '#5e8c4a', '#456e44')); const trunk = pal('#b8704e', '#7a4438');
    canyonWalls(K);
    const cotton = (gap, size, k, seed) => () => along(K, gap, (x, r) => { const w = size + Math.floor(r() * size * 0.5); const leaf = K.winter ? FROST : K.season === 'autumn' ? COTTONGOLD : COTTON; stand(K, crownTree(w, Math.round(w * 1.15), seedOf(r), { leaf: fade(leaf, K.low, k), trunk: fade(pal('#d0b490', '#6a4a42'), K.low, k) }, { crown: 0.72, trunk: 0.09 }), x, 3); }, seed);
    const pines = (gap, n, size, k, seed) => firStands(K, gap, n, size, k, seed, PONDER, trunk);
    return ridges(K, 'woods', wood, { pale: 0.26, scale: 150, on: [
      () => { pines(190, [1, 3], [7, 14, 8], 0.26, 2)(); cotton(170, 10, 0.26, 12)(); },
      () => { pines(260, [1, 2], [9, 18, 10], 0.12, 3)(); cotton(210, 14, 0.12, 13)(); along(K, 330, (x, r) => boulder(K, x, 5 + r() * 5, fade(pal('#f0b890', '#cc7c5c', '#8f403c'), K.low, 0.12)), 23); },
      () => { pines(330, [1, 2], [11, 24, 12], 0, 4)(); cotton(270, 19, 0, 14)(); along(K, 380, (x, r) => boulder(K, x, 6 + r() * 6, pal('#f0b890', '#cc7c5c', '#8f403c')), 24); },
    ] });
  },
  // Crater Rim: gray dust, craters in it, boulders the rims threw out
  'bg-space'(K) {
    const marks = (gap, size, seed) => (cols) => {
      along(K, gap, (x, r) => { // a crater seen from the side: a dark bowl, its far rim lit
        const cx = clamp(x, 24, NP - 24); const rx = size + Math.floor(r() * size); const y = topOf(K, cx) + 7 + Math.floor(r() * 9);
        for (let dy = -2; dy <= 2; dy += 1) for (let dx = -rx; dx <= rx; dx += 1) { if ((dx / rx) ** 2 + (dy / 2.4) ** 2 > 1) continue; K.p.set(cx + dx, y + dy, dy < -1 ? cols[0] : dy > 0 ? cols[3] : lit(cols[3], -0.18)); }
      }, seed);
      along(K, gap * 1.4, (x, r) => boulder(K, x, 2 + r() * size * 0.6, [cols[0], cols[2], lit(cols[3], -0.2)]), seed + 9);
    };
    return ridges(K, 'soft', pal('#d0d4ec', '#9296bc', '#666a96', '#44486e'), { pale: 0.32, scale: 150, on: [marks(150, 5, 2), marks(130, 7, 3), marks(160, 9, 4)] });
  },
  // Rainbow Slide: hills of ice cream, lollipops and gumdrops on them, sprinkles all over
  'bg-rainbow'(K) {
    const pairs = [['#ff6b6b', '#ffffff'], ['#4dabf7', '#fff3bf'], ['#69db7c', '#ffffff'], ['#b197fc', '#ffe3f1']];
    const sweets = (gap, size, seed) => () => {
      along(K, gap, (x, r) => { const rad = size + Math.floor(r() * 3); const [a, b] = pairs[Math.floor(r() * pairs.length)]; stand(K, lollipop(rad, rad + 2 + Math.floor(r() * rad * 1.5), a, b, x), x, 2); }, seed);
      along(K, gap * 0.7, (x, r) => { const cx = clamp(x, 10, NP - 10); const c = C(['#ff8787', '#ffd43b', '#74c0fc', '#8ce99a'][Math.floor(r() * 4)]); const y = topOf(K, cx); const R = size + 1; for (let dy = -R; dy <= 0; dy += 1) for (let dx = -R; dx <= R; dx += 1) if (dx * dx + dy * dy * 1.5 <= R * R + 1) K.p.set(cx + dx, y + 1 + dy, dx + dy * 1.4 < -R ? lit(c, 0.4) : dx > R * 0.5 ? lit(c, -0.16) : c); }, seed + 9);
    };
    return ridges(K, 'soft', pal('#ffffff', '#ffdcee', '#ffbcdc', '#f49cc8'), { back: pal('#ffffff', '#ece2ff', '#d8c8fc', '#bca8f0'), mid: pal('#ffffff', '#e4f8ee', '#c4eed8', '#a0dcc0'), on: [sweets(170, 3, 2), sweets(150, 4, 3), sweets(170, 5, 4)], each: (i) => specks(K, pal('#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#b197fc'), 0.03 + i * 0.02, 5 + i, 22) }); // (sprinkles)
  },
  // Golden Comet Trail: violet rock with a gold rim, crystals growing out of it
  'bg-galaxy'(K) {
    const gold = pal('#ffffff', '#fff3bf', '#fcc419', '#e67700'); const viol = pal('#ffffff', '#e0c8ff', '#9775fa', '#5f3dc4'); const cyan = pal('#ffffff', '#c8f4ff', '#3bc9db', '#1c7c94');
    const grows = (gap, size, k, seed) => () => along(K, gap, (x, r) => { const n = 1 + Math.floor(r() * 3); for (let i = 0; i < n; i += 1) { const w = 3 + Math.floor(r() * (size * 0.3)); const h = size + Math.floor(r() * size * 1.4); const q = r(); stand(K, crystal(w, h, fade(q < 0.45 ? viol : q < 0.85 ? gold : cyan, K.low, k), (r() - 0.5) * 0.3), x + i * 5, 2); } }, seed);
    return ridges(K, 'soft', pal('#ffd43b', '#8466e0', '#5e40c4', '#3c268a'), { pale: 0.36, scale: 140, on: [grows(140, 8, 0.3, 2), grows(120, 10, 0.12, 3), grows(150, 13, 0, 4)], each: (i) => specks(K, pal('#ffe066', '#fff3bf', '#ffd43b'), 0.02 + i * 0.015, 5 + i, 22) }); // (gold dust)
  },
  // Sugar Sand Dune: more white dunes, sea oats and palms on them, little conch houses in candy colors
  'bg-keys'(K) {
    const grape = pal('#c8e07a', '#7cb850', '#4c9450', '#347048', '#24543e'); const trunk = pal('#c4a07c', '#7c5c4c');
    const palms = (gap, size, k, seed) => () => { const P = { leaf: fade(KEYPALM, K.low, k), trunk: fade(trunk, K.low, k) }; along(K, gap, (x, r) => { const n = 1 + Math.floor(r() * 2.6); for (let i = 0; i < n; i += 1) { const h = size + Math.floor(r() * size * 0.5); stand(K, palmTree(Math.round(h * 0.95), h, seedOf(r), P, (r() - 0.5) * 0.7), x + i * Math.round(size * 0.42), 2); } }, seed); };
    const grapes = (gap, size, k, seed) => () => along(K, gap, (x, r) => { const w = size + Math.floor(r() * size * 0.7); stand(K, crownTree(w, Math.round(w * 0.55), seedOf(r), { leaf: fade(grape, K.low, k), trunk: BARK }, { crown: 1, trunk: 0 }), x, 3); }, seed);
    const oats = (gap, tall, k, seed) => () => { const g = fade(pal('#7ca45c', '#a8c06c', '#f0d088', '#d8a45c'), K.low, k); along(K, gap, (x, r) => { const n = 3 + Math.floor(r() * 4); for (let i = 0; i < n; i += 1) { const h = tall + Math.floor(r() * tall); const y = topOf(K, x + i * 2) + 1; const bend = 0.6 + r() * 1.6; const at = (q) => x + i * 2 + Math.round(bend * (q / h) ** 2 * 3); for (let q = 0; q < h; q += 1) K.p.set(at(q), y - q, q > h - 5 ? g[2 + (q % 2)] : g[q % 3 === 0 ? 1 : 0]); K.p.set(at(h) + 1, y - h + 2, g[2]); } }, seed); };
    const houses = (gap, k, seed) => () => along(K, gap, (x, r) => { const w = 25 + 4 * Math.floor(r() * 2); stand(K, conchHouse(w, CANDY[Math.floor(r() * CANDY.length)], (c) => mixc(c, K.low, k)), x, 3); }, seed);
    return ridges(K, 'soft', pal('#fffdf6', '#fff6e8', '#f7e6d2', '#e6cbbc'), { pale: 0.36, on: [
      () => { grapes(120, 12, 0.32, 12)(); palms(170, 18, 0.32, 2)(); },
      () => { grapes(150, 15, 0.14, 13)(); palms(210, 25, 0.14, 3)(); houses(230, 0.1, 8)(); oats(60, 5, 0.12, 5)(); },
      () => { palms(330, 33, 0, 4)(); grapes(210, 20, 0, 14)(); oats(34, 8, 0, 6)(); },
    ], each: (i) => specks(K, pal('#fffefa', '#f4b8a8', '#e8c4a4'), 0.02 + i * 0.03, 9 + i, 30) }); // (bits of shell)
  },
  // Smugglers' Slide: jungle over the bay, Skull Rock looking out of it, the masts of ships behind it, huts on stilts with a lamp lit
  'bg-pirate'(K) {
    const jungle = pal(PR.leaf[5], PR.leaf[4], PR.leaf[3], PR.leaf[2]); const trunk = pal(PR.tar[5], PR.tar[3]);
    const palms = (gap, size, k, seed) => () => { const P = { leaf: fade(PIRPALM, K.low, k), trunk: fade(trunk, K.low, k) }; along(K, gap, (x, r) => { const n = 1 + Math.floor(r() * 2.6); for (let i = 0; i < n; i += 1) { const h = size + Math.floor(r() * size * 0.6); stand(K, palmTree(Math.round(h * 0.9), h, seedOf(r), P, (r() - 0.5) * 0.7), x + i * size * 0.4, 3); } }, seed); };
    const giants = (gap, size, k, seed) => () => along(K, gap, (x, r) => { const w = size + Math.floor(r() * size * 0.5); stand(K, crownTree(w, Math.round(w * 1.2), seedOf(r), { leaf: fade(PIRLEAF, K.low, k), trunk: fade(trunk, K.low, k) }, { crown: 0.62, trunk: 0.1 }), x, 6); }, seed);
    const huts = (gap, k, seed) => () => along(K, gap, (x, r) => stand(K, stiltHut(seedOf(r), (c) => mixc(c, K.low, k)), x, 3), seed);
    const hz = (k) => (c) => mixc(c, K.low, k);
    return ridges(K, 'woods', jungle, { pale: 0.36, bump: 4, scale: 150, on: [
      () => { [[0.2, 0], [0.56, 1], [0.86, 0]].forEach(([f, v]) => stand(K, shipMasts(v, hz(0.24)), NP * f, 9)); palms(150, 17, 0.32, 2)(); },
      () => { stand(K, skullRock(66, 60, hz(0.1)), NP * 0.36, 9); stand(K, skullRock(48, 44, hz(0.14)), NP * 0.93, 7); giants(230, 17, 0.14, 13)(); palms(170, 24, 0.14, 3)(); huts(520, 0.08, 8)(); },
      () => { giants(330, 25, 0, 14)(); palms(250, 33, 0, 4)(); },
    ], each: (i) => specks(K, pal(PR.red[3], PR.gold[3], PR.bone[4]), 0.004 + i * 0.006, 9 + i, 14) }); // (flowers in the leaves)
  },
  // Old Seven Mile Bridge: no hill at all but the sea, low green keys in it, and the new bridge running along beside the old one
  'keys-bridge'(K) {
    const { p, N } = K; const sea = pal('#a4ece0', '#54d0cc', '#24a8bc', '#147c9c'); const all = steps([sea[0], sea[1], sea[2], sea[3]], 5);
    const y0 = CREST - 6; // the skyline
    for (let y = y0; y < NH; y += 1) for (let x = 0; x < NP; x += 1) {
      const f = (y - y0) / (NH - y0); const shoal = N(x, y * 4, 120, K.seed) - 0.5; // pale water over sand, dark over the grass
      p.set(x, y, dith(all, clamp((f * 0.85 + 0.12 + shoal * 0.42) * (all.length - 1), 0, all.length - 1), x, y));
    }
    for (let y = y0 + 3; y < NH; y += 3) for (let x = 0; x < NP; x += 1) if (N(x, y * 7, 10 + (y - y0) * 0.16, 41) > 0.74) p.set(x, y, mixc(p.get(x, y), WHITE, y < y0 + 30 ? 0.5 : 0.3)); // glints
    // the keys: mangroves right down to the water, a line of sand, their shade on the sea
    const key = (cx, w, h, k, foot) => {
      const g = fade(pal('#b4d868', '#64ac54', '#3a8450', '#24604a'), K.low, k); const sand = mixc(C('#fff4dc'), K.low, k * 0.7);
      for (let i = -w; i <= w; i += 1) {
        const x = ((cx + i) % NP + NP) % NP; const e = Math.sqrt(1 - (i / w) ** 2); const t = Math.round(h * e ** 0.8 * (0.62 + 0.5 * N(x, foot, 9, 61)) + 1.5 * Math.abs(Math.sin(i * 0.7)));
        for (let q = 0; q < t; q += 1) { const n = N(x, q * 2, 5, 62) + (q > t - 3 ? 0.25 : 0) - 0.3 * (1 - q / t); p.set(x, foot - q, q === t - 1 ? g[0] : n > 0.6 ? g[1] : n < 0.32 ? g[3] : g[2]); }
        if (e > 0.25) p.set(x, foot + 1, sand); if (e > 0.5) for (let q = 2; q < 4; q += 1) if ((x + q) % 3) p.tint(x, foot + q, g[3], 0.35);
      }
    };
    [[90, 74, 7], [350, 40, 5], [610, 96, 8], [860, 34, 5], [1090, 70, 7], [1370, 52, 6]].forEach(([x, w, h]) => key(x, w, h, 0.38, y0 + 1));
    const T = { leaf: fade(KEYPALM, K.low, 0.14), trunk: fade(pal('#c4a07c', '#7c5c4c'), K.low, 0.14) }; const r = rng(K.seed + 71);
    [[230, 66], [800, 84], [1290, 58]].forEach(([x, w]) => { for (let i = -2; i <= 2; i += 1) { const h = 20 + Math.floor(r() * 12); const t = palmTree(h, h, seedOf(r), T, (r() - 0.5) * 0.7); p.stamp(t, x + i * w * 0.26 - h / 2 + r() * 8, y0 + 18 - h); } key(x, w, 13, 0.14, y0 + 16); });
    p.stamp(conchHouse(29, CANDY[0], (c) => mixc(c, K.low, 0.1)), 826, y0 - 4); p.stamp(conchHouse(25, CANDY[2], (c) => mixc(c, K.low, 0.1)), 198, y0 - 3);
    // the new bridge: one long pale deck on pairs of posts, a truck or a car on it here and there
    const st = fade(pal('#fffaf0', '#dcd6d4', '#a8a4b8', '#787898'), K.low, 0.1); const dy = y0 + 24;
    for (let x = 0; x < NP; x += 1) { p.set(x, dy - 2, x % 6 < 4 ? st[1] : st[2]); p.set(x, dy, st[0]); p.set(x, dy + 1, st[1]); p.set(x, dy + 2, st[2]); p.set(x, dy + 3, st[3]); if (x % 3) p.tint(x, dy + 24, sea[3], 0.5); if (x % 4 > 1) p.tint(x, dy + 25, sea[3], 0.4); }
    for (let x = 16; x < NP; x += 48) {
      for (let i = -5; i <= 6; i += 1) p.set(x + i, dy + 4, st[2]);
      for (const at of [-4, 3]) for (let q = 5; q < 20; q += 1) { p.set(x + at, dy + q, st[0]); p.set(x + at + 1, dy + q, st[1]); p.set(x + at + 2, dy + q, st[3]); }
      for (let i = -6; i <= 7; i += 1) { p.set(x + i, dy + 20, h2(i, x, 5) < 0.6 ? WHITE : sea[0]); if (i % 2) for (let q = 21; q < 28; q += 2) p.tint(x + i + (q % 4 ? 1 : 0), dy + q, st[1], 0.35); }
    }
    [[130, '#ff7a6b', 7], [420, '#ffd43b', 12], [700, '#5cc8e8', 7], [1010, '#ffffff', 13], [1240, '#ff9ac0', 7], [1450, '#8cd47c', 8]].forEach(([x, c, w]) => { const a = C(c); for (let i = 0; i < w; i += 1) for (let q = 1; q < 4; q += 1) if (!(q === 3 && (i < 1 || i > w - 2) && w < 10)) p.set(x + i, dy - q, q === 3 ? lit(a, 0.4) : q === 2 && i % 3 === 1 ? C('#3c4a78') : a); p.set(x + 1, dy - 1, C('#2c2850')); p.set(x + w - 2, dy - 1, C('#2c2850')); });
    // a sailboat or two on the near water
    [[300, 0], [930, 1], [1400, 2]].forEach(([x, v]) => { const y = dy + 40 + v * 4; const c = C(['#ff8fa3', '#ffd43b', '#7cc8ff'][v]); for (let q = 0; q < 15; q += 1) { for (let i = 1; i <= Math.round((15 - q) * 0.55); i += 1) p.set(x + i, y - 2 - q, i < 3 ? WHITE : q % 5 === 1 ? c : C('#eef0fa')); for (let i = 1; i <= Math.round((13 - q) * 0.32); i += 1) p.set(x - i, y - 2 - q, C('#d4d8ec')); p.set(x, y - 2 - q, C('#8a6a5c')); } for (let i = -6; i <= 9; i += 1) { p.set(x + i, y - 1, C('#fffaf0')); if (i > -6 && i < 8) p.set(x + i, y, c); if (i % 3) p.tint(x + i, y + 2, WHITE, 0.4); } });
    return sea;
  },
};
/** Zion's walls behind the woods: towers of sandstone, red at the foot and cream on top, dark streaks down them, a slot between two here and there. */
function canyonWalls(K) {
  const { p } = K; const r = rng(K.seed * 17 + 5); const haze = 0.24; const s0 = K.seed + 40;
  const RED = fade(pal('#f0b48c', '#d98a68', '#c06a50', '#9c4e44', '#7a3a3c'), K.low, haze); const CREAM = fade(pal('#fffaea', '#f4e4c8', '#e0c4a4', '#c49c88', '#a87c74'), K.low, haze); const GREEN = fade(pal('#76a85a', '#4c7a4c'), K.low, haze);
  for (let x0 = 0; x0 < NP - 40;) {
    const w = Math.min(NP - x0, 70 + Math.floor(r() * 130)); const top = 20 + Math.floor(r() * 15); const dome = 3 + r() * 7; const cream = 0.3 + r() * 0.2; const slot = r() < 0.3 ? Math.floor(w * (0.35 + r() * 0.3)) : -99;
    for (let i = 0; i < w; i += 1) {
      const x = x0 + i; const u = (i + 0.5) / w; const e = Math.abs(u - 0.5) * 2; const step = Math.round((h2(i >> 3, 7, s0 + x0) - 0.5) * 5); // (its top is broken into blocks)
      const y0 = top + Math.round(dome * e ** 4 * 3) + step; if (slot > 0 && Math.abs(i - slot) < 3) { for (let y = y0 + 6; y < NH; y += 1) p.set(x, y, i === slot - 2 ? RED[3] : i === slot + 2 ? RED[1] : lit(RED[4], -0.3)); continue; }
      const face = h2(i >> 2, 3, s0 + x0) * 0.55 + h2(i >> 4, 5, s0 + x0) * 0.45; // flutes down the wall, some in the sun, some not
      const line = y0 + (56 - y0) * cream + (K.N(x, 0, 26, 71) - 0.5) * 12;
      for (let y = y0; y < NH; y += 1) {
        const inCream = y < line + (bayer(x, y) - 0.5) * 9 || (y < line + 22 * h2(i >> 1, 9, s0) && h2(i >> 1, 11, s0) < 0.25); // the cream runs down over the red in streaks
        const T = inCream ? CREAM : RED; let k = face < 0.3 ? 1 : face < 0.68 ? 2 : 3;
        if (u < 0.1) k = Math.max(0, k - 1); else if (u > 0.86) k = Math.min(4, k + 1);
        if ((y + Math.round(K.N(x, y, 30, 73) * 6)) % 17 < 1 && h2(i >> 2, y, s0) < 0.7) k = Math.min(4, k + 1); // a ledge's shade
        if (y - y0 < 2) k = 0;
        p.set(x, y, T[k]);
      }
      if (K.winter ? e < 0.9 : h2(i >> 1, 13, s0) < 0.35) for (let k = 0; k < 2 + Math.floor(h2(i, 15, s0) * 3); k += 1) p.set(x, y0 - k + 1, K.winter ? WHITE : GREEN[k ? 0 : 1]); // little trees along the rim (or snow)
    }
    x0 += w + (r() < 0.45 ? Math.floor(r() * 26) : 0);
  }
}
// Buccaneer Bay's own (its colors are the map's: PR in js/pirateart.js). tone(c): the haze a thing stands in.
const PIRPALM = pal(PR.leaf[6], PR.leaf[5], PR.leaf[4], PR.leaf[3], PR.leaf[2]);
const PIRLEAF = pal(PR.leaf[5], PR.leaf[4], PR.leaf[3], PR.leaf[2], PR.leaf[1]);
/** Skull Rock: a crag the sea and the rain have worn into a skull. Bushes on its crown, moss down it, dark in its eyes. */
function skullRock(w, h, tone = (c) => c) {
  const p = new Pic(w, h); const T = PR.rock.map((c) => tone(C(c))); const cx = w / 2; const top = 7; const cr = (h - top) * 0.36; const cy = top + cr;
  const g = [PR.leaf[5], PR.leaf[4], PR.leaf[3], PR.leaf[2]].map((c) => tone(C(c)));
  const half = (y) => { // the outline: a round crown, cheeks, a jaw, the rubble at its foot
    const t = (y - top) / (h - top);
    if (t < 0) return -1;
    const crown = Math.sqrt(Math.max(0, 1 - ((y - cy) / cr) ** 2)) * w * 0.44;
    const face = t < 0.62 ? w * 0.4 : t < 0.7 ? w * (0.4 - (t - 0.62) * 1.5) : t < 0.88 ? w * 0.28 : w * (0.28 + (t - 0.88) * 1.6);
    return y < cy ? crown : Math.max(y < cy + cr ? crown : 0, face);
  };
  for (let y = 0; y < h; y += 1) {
    const hw = half(y); if (hw < 0) continue;
    const e = hw + (h2(y >> 1, 1, w) - 0.5) * 2.4;
    for (let x = Math.ceil(cx - e); x <= cx + e; x += 1) {
      const u = (x - cx) / (w * 0.44); const v = (y - cy) / (h * 0.5);
      const n = (h2(x >> 2, y >> 1, 5) - 0.5) * 0.22 + (h2(x >> 1, y >> 2, 6) - 0.5) * 0.16;
      let l = 0.56 - u * 0.42 - v * 0.5 + n; // lit from the upper left
      if ((y + Math.round(3 * Math.sin(x * 0.12))) % 9 === 0 && h2(x >> 2, y, 7) < 0.6) l -= 0.2; // layers in the stone
      if (Math.abs(x - (cx - e)) < 1.2) l += 0.2; if (Math.abs(x - (cx + e)) < 2) l -= 0.18;
      p.set(x, y, dith(T, clamp(l * 6, 0.6, 6), x, y));
    }
  }
  const hole = (hx, hy, rx, ry) => { for (let y = Math.floor(hy - ry - 1); y <= hy + ry + 1; y += 1) for (let x = Math.floor(hx - rx - 1); x <= hx + rx + 1; x += 1) { const d = ((x - hx) / rx) ** 2 + ((y - hy) / ry) ** 2; if (d <= 1) p.set(x, y, y < hy - ry * 0.35 || x < hx - rx * 0.55 ? tone(C(PR.ink)) : d > 0.72 ? T[1] : T[0]); else if (d < 1.42 && p.on(x, y) && y > hy) p.set(x, y, T[5]); } };
  const ey = cy + cr * 0.36;
  hole(cx - w * 0.19, ey, w * 0.125, h * 0.105); hole(cx + w * 0.17, ey, w * 0.12, h * 0.1);
  for (let k = 0; k < h * 0.09; k += 1) for (let i = -Math.floor(k * 0.7); i <= k * 0.7; i += 1) p.set(cx - 1 + i, ey + h * 0.13 + k, tone(C(PR.ink))); // the nose
  const my = Math.round(top + (h - top) * 0.76); // the mouth: a cave with teeth of rock
  for (let x = Math.round(cx - w * 0.21); x <= cx + w * 0.2; x += 1) for (let k = 0; k < h * 0.1; k += 1) { const tooth = (x + 40) % 5; p.set(x, my + k, tooth && k < h * 0.055 ? (tooth === 1 ? T[6] : tooth === 4 ? T[3] : T[5]) : tone(C(PR.ink))); }
  const crack = (x, y, n, d) => { for (let k = 0; k < n; k += 1) { p.set(x, y + k, T[1]); if (h2(k, x, 4) < 0.55) x += d; } };
  crack(Math.round(cx + w * 0.16), Math.round(top + cr * 0.3), Math.round(cr * 0.6), 1); crack(Math.round(cx - w * 0.3), Math.round(ey + h * 0.14), Math.round(h * 0.12), 1);
  // bushes and a creeper on the crown
  for (let x = Math.round(cx - w * 0.3); x < cx + w * 0.34; x += 1) { let y = 0; while (y < h && !p.on(x, y)) y += 1; const n = 2 + Math.round(3.4 * Math.abs(Math.sin(x * 0.42)) * (0.6 + h2(x, 1, 3) * 0.6)); for (let k = -2; k < n; k += 1) p.set(x, y - k, g[k >= n - 1 ? 0 : k > 1 ? 1 : k > -1 ? 2 : 3]); }
  for (const [f, n] of [[0.24, 0.42], [0.8, 0.5], [0.72, 0.24]]) { let x = Math.round(w * f); for (let k = 0; k < h * n; k += 1) { if (p.on(x, top + 6 + k)) { p.set(x, top + 6 + k, g[k % 3 ? 2 : 3]); if (k % 3 === 0) p.set(x + (k % 2 ? 1 : -1), top + 6 + k, g[1]); } if (k % 7 === 6) x += h2(k, x, 9) < 0.5 ? 1 : -1; } }
  return p;
}
/** The masts of a ship at anchor behind the trees: yards, furled sails, rigging, a flag. v: 0 a three-master, 1 a smaller one. */
function shipMasts(v, tone) {
  const w = v ? 40 : 62; const h = v ? 40 : 52; const p = new Pic(w, h); const T = PR.tar.map((c) => tone(C(c))); const S = PR.sail.map((c) => tone(C(c)));
  const masts = v ? [[13, 6], [27, 12]] : [[12, 14], [31, 4], [48, 12]]; const rope = mixc(T[3], S[1], 0.4);
  masts.forEach(([x, top], i) => { const q = masts[i + 1]; if (q) for (let k = 0; k <= 24; k += 1) p.set(x + ((q[0] - x) * k) / 24, top + ((q[1] + 14 - top) * k) / 24, rope); for (const d of [-9, 9]) for (let k = 0; k < h - top - 8; k += 1) p.set(x + (d * k) / (h - top - 8), top + 8 + k, rope); });
  masts.forEach(([x, top], i) => {
    for (let y = top; y < h; y += 1) { p.set(x, y, T[5]); p.set(x + 1, y, T[2]); }
    [[top + 7, 8], [top + 18, 11]].forEach(([y, hw], j) => {
      for (let k = -hw; k <= hw; k += 1) { p.set(x + k, y, T[4]); const s = Math.abs(k) < hw - 1; if (s) { const d = (i + j) % 2 ? 2 + (Math.abs(k) % 4 ? 1 : 0) : 7 - Math.round((k / hw) ** 2 * 2); for (let e = 1; e <= d; e += 1) p.set(x + k, y + e, S[k < -hw * 0.3 ? 4 : k > hw * 0.5 || e === d ? 1 : 3]); } }
    });
    p.rect(x - 2, top + 5, 6, 1, T[4]);
  });
  const [fx, fy] = masts[v ? 0 : 1]; const K = tone(C(PR.ink)); for (let i = 0; i < 9; i += 1) for (let k = 0; k < 5; k += 1) p.set(fx + 2 + i, fy + k - 1 + Math.round(Math.sin(i * 0.8)), K); p.set(fx + 5, fy, S[4]); p.set(fx + 6, fy, S[4]); p.set(fx + 5, fy + 2, S[4]); p.set(fx + 7, fy + 2, S[4]); p.set(fx + 6, fy + 1, S[4]);
  return p;
}
/** The sails the bikes fly through on Buccaneer Bay (js/bike.js), in game pixels: `mid` is where you go through, `low` to `high` how far up your wheels may be. */
export const SAIL = { w: 56, h: 122, fine: 2, mast: 4, mid: 30, low: 22, high: 102, looks: 3 };
/** The row (fine pixels) under the spar at column x: a sail tears below it. */
export const underSpar = (x) => 51 - (33 * (x - 10)) / (SAIL.w * SAIL.fine - 14);
/** One of them: a big sail on a mast, a spar along its top and its foot, full of wind. look 0 red stripes, 1 patched, 2 black with a skull. */
export function paintSail(look) {
  const k = SAIL.fine; const w = SAIL.w * k; const h = SAIL.h * k; const p = new Pic(w, h); const T = PR.tar.map((c) => C(c)); const S = PR.sail.map((c) => C(c)); const R = PR.red.map((c) => C(c)); const K = C(PR.ink); const N = PR.iron.map((c) => C(c));
  const mx = SAIL.mast * k; const x0 = mx + 6; const x1 = w - 7; const topAt = (u) => 44 - u * 30; const footAt = (u) => h - 46 - 6 * Math.sin(u * 3.14) + u * 4;
  for (let x = x0; x <= x1; x += 1) {
    const u = (x - x0) / (x1 - x0); const a = Math.round(topAt(u)) + 4; const b = Math.round(footAt(u));
    for (let y = a; y <= b; y += 1) {
      const v = (y - a) / (b - a);
      // it bellies out: brightest up and left of the middle, dark along the leech and the foot; seams from top to foot
      const belly = Math.sin(u * 3.14) * Math.sin(v * 3.14); const fold = Math.sin(u * 16 + v * 2.2) * 0.35 * (1 - belly * 0.7);
      let t = 1.2 + belly * 2 + (0.5 - u) * 1.3 + (0.45 - v) * 0.9 + fold + (((x * 3 + y * 5) % 4) - 1.5) * 0.1;
      const seam = Math.round(u * 60 + Math.sin(v * 3.14) * 3) % 12 === 0; if (seam) t -= 0.8;
      const i = clamp(Math.round(t), 0, 4); let c = S[i];
      if (look === 0 && Math.floor((v * 7 + Math.sin(u * 3.14) * 0.5)) % 2 === 1) c = R[clamp(i, 0, 3)];
      if (look === 2) c = mixc(N[clamp(i, 0, 3)], K, 0.35);
      p.set(x, y, c);
    }
    p.set(x, b + 1, K);
  }
  // reef points: little ropes in a row
  for (let x = x0 + 6; x < x1 - 4; x += 9) { const u = (x - x0) / (x1 - x0); const y = Math.round(footAt(u)) - 16; for (let q = 0; q < 5; q += 1) p.set(x + (q > 2 ? 1 : 0), y + q, look === 2 ? S[1] : T[4]); }
  if (look === 1) { // patches, sewn on
    for (const [x, y, a, b, c] of [[24, 62, 15, 13, R[2]], [68, 106, 17, 14, C(PR.sea[4])], [70, 44, 11, 11, C(PR.gold[3])]]) for (let j = 0; j < b; j += 1) for (let i = 0; i < a; i += 1) { const e = i === 0 || j === 0 || i === a - 1 || j === b - 1; p.set(x + i, y + j, e ? ((i + j) % 3 ? mixc(c, K, 0.45) : S[4]) : (i + j) % 6 === 0 ? mixc(c, S[4], 0.35) : j > b - 4 ? mixc(c, K, 0.16) : c); }
  }
  if (look === 2) { // a grinning skull and two crossed bones
    const B = PR.bone.map((c) => C(c)); const cx = 60; const cy = 92;
    for (const s of [-1, 1]) for (let q = -23; q <= 23; q += 0.5) { const x = cx + q; const y = cy + 15 + s * q * 0.42; for (let e = -1; e <= 2; e += 1) p.set(x, y + e, e < 0 ? B[4] : e < 2 ? B[2] : B[0]); if (Math.abs(q) > 20) for (const e of [-4, -3, 4, 5]) p.set(x, y + e, e < 0 ? B[3] : B[1]); }
    for (let j = -14; j <= 15; j += 1) for (let i = -14; i <= 14; i += 1) { const jaw = j > 6; if (jaw ? Math.abs(i) > 8 - (j > 13 ? 2 : 0) : (i / 14) ** 2 + (j / 14) ** 2 > 1) continue; const l = (-i - j * 0.8) / 20; p.set(cx + i, cy + j, l > 0.35 ? B[4] : l > -0.2 ? B[3] : l > -0.6 ? B[2] : B[1]); }
    for (const s of [-1, 1]) for (let j = -4; j <= 4; j += 1) for (let i = -4; i <= 4; i += 1) if (i * i + j * j < 19) p.set(cx + s * 6 + i, cy + j, K);
    for (let j = 0; j < 4; j += 1) for (let i = -(j >> 1); i <= (j >> 1); i += 1) p.set(cx + i, cy + 5 + j, K); for (let i = -7; i <= 7; i += 1) p.set(cx + i, cy + 11, i % 3 ? K : B[1]);
  }
  // the spars, the mast, rings of rope that hold the sail to it
  const spar = (xa, ya, xb, yb) => { const n = xb - xa; for (let i = 0; i <= n; i += 1) { const y = Math.round(ya + ((yb - ya) * i) / n); [K, T[6], T[5], T[3], K].forEach((c, q) => p.set(xa + i, y + q - 1, i === 0 || i === n ? K : c)); } };
  spar(mx + 2, 46, w - 4, 13); spar(mx + 2, h - 44, w - 4, h - 40);
  for (let y = 2; y < h; y += 1) [K, T[6], T[5], T[5], T[4], T[3], K].forEach((c, i) => p.set(mx - 3 + i, y, y === 2 ? K : c));
  for (let y = 58; y < h - 48; y += 12) for (let i = -4; i <= 6; i += 1) { p.set(mx + i, y, S[2]); p.set(mx + i, y + 1, T[2]); }
  p.line(mx + 1, 4, w - 6, 12, T[2]); // the rope that holds the spar up
  for (let i = 0; i < 14; i += 1) for (let j = 0; j < 7 - (i >> 2); j += 1) p.set(mx + 4 + i, 3 + j + Math.round(Math.sin(i * 0.6) * 1.4), j === 0 ? R[3] : i > 11 ? R[1] : R[2]); // a streamer
  return p.canvas();
}
/** A smugglers' hut on stilts, palm leaves for a roof, a lamp in the window. */
function stiltHut(seed, tone) {
  const p = new Pic(34, 34); const T = PR.tar.map((c) => tone(C(c))); const G = PR.sand.map((c) => tone(C(c))); const L = PR.lit.map((c) => tone(C(c)));
  for (let k = 0; k < 11; k += 1) for (let x = 15 - Math.round(k * 1.35); x <= 17 + Math.round(k * 1.35); x += 1) p.set(x, 1 + k, G[clamp((k === 0 ? 4 : x < 16 ? 3 : 2) - (h2(x, k >> 1, seed) < 0.4 ? 1 : 0) - (k === 10 ? 1 : 0), 0, 6)]);
  for (let x = 1; x < 32; x += 1) if (h2(x, 3, seed) < 0.6) p.set(x, 12, G[1]);
  for (let y = 12; y < 23; y += 1) for (let x = 6; x < 27; x += 1) p.set(x, y, y === 12 ? T[2] : x % 4 === 2 ? T[3] : x < 16 ? T[5] : T[4]);
  p.rect(9, 15, 5, 5, T[1]); p.rect(10, 16, 3, 3, L[1]); p.set(10, 16, L[2]); p.rect(19, 14, 5, 9, T[1]); p.rect(20, 15, 3, 8, T[2]);
  p.rect(3, 23, 28, 1, T[6]); p.rect(3, 24, 28, 1, T[3]); for (const x of [5, 14, 27]) { for (let y = 25; y < 34; y += 1) { p.set(x, y, T[4]); p.set(x + 1, y, T[2]); } } p.line(6, 26, 14, 32, T[3]); p.line(27, 26, 16, 32, T[3]);
  return p;
}
const COTTON = pal('#d8ec94', '#a8d068', '#7cb054', '#548c48', '#3a6e42');
const COTTONGOLD = pal('#fff2a8', '#fadc74', '#eebe48', '#d09a34', '#a8702a');
const PONDER = pal('#a2c670', '#6c9c54', '#46804a', '#2c5e42', '#1c3c36');
const KEYPALM = pal('#d4ec7c', '#7cc456', '#44984e', '#2c6e48', '#1e5444');
/** The candy colors of the conch houses: [wall, its shade, shutters]. */
const CANDY = [pal('#ffc4cc', '#e8949c', '#3c9cac'), pal('#fff0a8', '#ecc47c', '#4c8cd0'), pal('#b0ecd8', '#78c4bc', '#f0787c'), pal('#c4dcff', '#94acdc', '#fffaf0')];
/** A little wooden conch house on posts, with a tin roof and a porch. tone(c): the haze it stands in. */
function conchHouse(w, [wall, shade, shut], tone) {
  const p = new Pic(w + 4, 26); const T = (h) => tone(Array.isArray(h) ? h : C(h)); const tin = ['#f4f8ff', '#c8d4e4', '#94a4c0', '#6c7898'].map(T); const m = 2;
  for (let q = 0; q < 8; q += 1) { const cut = 7 - q; for (let i = cut; i < w + 4 - cut; i += 1) p.set(i, q + 1, q === 7 ? tin[3] : (i - cut) % 4 === 0 ? tin[2] : i < w * 0.55 ? tin[0] : tin[1]); }
  for (let y = 9; y < 21; y += 1) for (let i = 0; i < w; i += 1) p.set(m + i, y, y === 9 ? T(lit(shade, -0.15)) : i > w * 0.68 ? T(shade) : y % 3 === 0 ? T(mixc(wall, shade, 0.4)) : T(wall));
  const win = (x) => { p.rect(x, 12, 4, 5, T('#4a6a9c')); p.set(x, 12, T('#c8f0ff')); p.set(x + 1, 13, T('#a0d8f0')); p.rect(x - 2, 12, 2, 5, T(shut)); p.rect(x + 4, 12, 2, 5, T(lit(shut, -0.15))); };
  win(m + 4); win(m + w - 8); const d = m + Math.round(w / 2) - 2; p.rect(d, 12, 4, 9, T(lit(shut, -0.2))); p.set(d + 3, 16, T('#fff3bf'));
  for (let i = 0; i < w + 2; i += 1) { p.set(1 + i, 21, T('#fffaf0')); p.set(1 + i, 22, T('#c4b4b4')); if (i % 3 === 0 && (i < w / 2 - 3 || i > w / 2 + 3)) { p.set(1 + i, 19, T('#fffaf0')); p.set(1 + i, 20, T('#fffaf0')); } }
  for (const x of [2, Math.round(w / 2), w]) p.rect(x, 23, 2, 3, T('#a48c84'));
  return p;
}
const JUNGLE4 = pal('#86d060', '#46a84e', '#2e8842', '#1f6a38');

/** The next hill over, as { pic, foot, tint }: foot is the haze its lower slopes are lost in. */
function paintNear(id, o) {
  const p = new Pic(NP, NH); const seed = 3 + Object.keys(NEAR).indexOf(id) * 5;
  const K = { p, N: loopNoise(NP), seed, ...o };
  const cols = (NEAR[id] || NEAR['bg-meadow'])(K);
  // haze lying in the valley: thin under the tops, whole at the picture's foot
  const foot = mixc(cols[3], o.low, o.mist ?? 0.5);
  const y0 = CREST + 44; const y1 = NH - 4;
  for (let y = y0; y < NH; y += 1) for (let x = 0; x < NP; x += 1) {
    if (!p.on(x, y)) continue;
    const f = (y - y0) / (y1 - y0) + (K.N(x, y * 2.5, 40, 91) - 0.5) * 0.5 * (1 - (y - y0) / (y1 - y0)); // (it lies in wisps)
    // five strengths, dithered from one to the next: a plain dither of dark leaves and pale haze is a grid
    if (y >= y1) p.set(x, y, foot); else p.tint(x, y, foot, Math.min(1, Math.floor(clamp(f, 0, 1) ** 1.25 * 5 + bayer(x, y)) / 5));
  }
  return { pic: p.canvas(), foot: rgbHex(...foot), tint: rgbHex(...mixc(cols[2], foot, 0.45)) };
}

/** The sea close by, under the old bridge's arches: glints on it, dark patches of sea grass in it. It goes on for as deep as the view does. */
function seaUnder(foot) {
  const H = 120; const p = new Pic(NP, H); const N = loopNoise(NP); const base = C(foot); const deep = mixc(base, C('#0c5c84'), 0.5); const glint = mixc(base, WHITE, 0.4);
  for (let y = 0; y < H; y += 1) { const mid = Math.min(1, Math.min(y, H - 1 - y) / 24); for (let x = 0; x < NP; x += 1) { const n = N(x, y * 3.4, 90, 77); if (n * mid > 0.5 + bayer(x, y) * 0.12) p.set(x, y, mixc(base, deep, 0.55)); if (y % 7 === 3 && N(x, y * 9, 17, 78) > 0.76) p.set(x, y, glint); } }
  return p.canvas();
}

/**
 * Paints what is behind a hill. hill: from hillFor (js/slopes.js); o: { W, H: the view in game
 * pixels, season }. Returns what drawHill draws, and `tint`: a color for things that stand on
 * the hill but should sit back from the riders.
 */
export function paintHill(hill, o) {
  const { W, H } = o; const winter = o.season === 'winter' && Boolean(hill.snowy);
  const hz = Math.round(H * HORIZON);
  const back = paintBack(hill.id, { W, wide: W + Math.round(SKY_REACH / PAR), h: hz, snowy: winter, autumn: o.season === 'autumn', water: WATER[hill.id], front: false, tall: true });
  const near = paintNear(hill.look || hill.id, { season: o.season, winter, low: C(back.low), ...(hill.look === 'keys-bridge' ? { mist: 0.12 } : {}) });
  const B = { back, near: near.pic, foot: near.foot, tint: near.tint, hz, VW: W * FZ, VH: H * FZ, id: hill.id, season: o.season, winter, snowy: Boolean(hill.snowy), props: new Map() };
  if (hill.look === 'keys-bridge') B.under = seaUnder(near.foot);
  // (all of the hill's scenery is painted now, so no frame of the run has to wait for a tree)
  for (const kind of hill.props || []) for (let v = 0; v < 3; v += 1) B.props.set(`${kind}:${v}`, paintProp(B, kind, v));
  return B;
}

/**
 * Draws a hill's backdrop on a view in fine pixels. camX, camY: the view's left top corner on
 * the hill, in game pixels; the next hill climbs a little as the riders come down the slope.
 */
export function drawHill(ctx, b, t, camX, camY = 0) {
  drawSky(ctx, b.back, t, easeCam(camX * (SKY_PAR / PAR), b.back.reach));
  const y = Math.round((b.hz - clamp(camY * 0.006, -2, 5)) * FZ) - CREST - 4;
  const off = ((Math.round(camX * NEAR_PAR * FZ) % NP) + NP) % NP;
  for (let x = -off; x < b.VW; x += NP) ctx.drawImage(b.near, x, y);
  ctx.fillStyle = b.foot; ctx.fillRect(0, y + NH, b.VW, b.VH - y - NH);
  if (b.under) for (let v = y + NH; v < b.VH; v += b.under.height) for (let x = -off; x < b.VW; x += NP) ctx.drawImage(b.under, x, v);
}

// ---------- what grows along the hill ----------
// The scenery behind the riders: trees, plants and a few built things, each hill's own
// (HILLS[id].props in js/slopes.js). It has no outline and a little of the next hill's haze,
// so nothing here can be taken for something in the way. Things that did look like that (a
// rock, a block of ice, a bale of hay, a steam vent) are plants here instead.

const FROST = pal('#ffffff', '#e4edf8', '#b4c4da', '#8898b4', '#5c6a8a');
const GOLDEN = pal('#ffd27a', '#f6a23c', '#e0762a', '#b85424', '#8a3a1c');
const PINE = pal('#84c86a', '#4f9e54', '#367e48', '#26603c', '#1a4630');
const DARKBARK = pal('#5a4634', '#3a2c22');
const leafOf = (K) => (K.winter ? FROST : K.season === 'autumn' ? GOLDEN : GREENS);
const frames = (n, fn) => Array.from({ length: n }, (_, i) => fn(i / n));

/** Dots of color in a bush or a crown (berries, flowers). */
function dots(p, cols, seed, share = 0.07) {
  for (let y = 1; y < p.h - 2; y += 1) for (let x = 1; x < p.w - 1; x += 1) if (p.on(x, y) && p.on(x, y + 1) && h2(x, y, seed) < share && cols.length) p.set(x, y, C(cols[Math.floor(h2(x, y, seed + 1) * cols.length)]));
  return p;
}
/** A fern: fronds that arch out from one foot. cols: [light, mid, dark]. */
function fern(seed, cols, w = 28, h = 17) {
  const p = new Pic(w, h); const r = rng(seed); const n = 7;
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI * (0.1 + (0.8 * i) / (n - 1)) + (r() - 0.5) * 0.2; const len = (h - 4) * (0.8 + r() * 0.35);
    for (let k = 0; k <= len * 1.5; k += 1) {
      const t = k / (len * 1.5); const x = Math.round(w / 2 + Math.cos(a) * len * t * 1.25); const y = Math.round(h - 1 + Math.sin(a) * len * t + t * t * len * 0.42);
      p.set(x, y, cols[1]); if (k % 2 === 0 && t > 0.15) { p.set(x, y - 1, cols[0]); p.set(x, y + 1, cols[2]); }
    }
  }
  return p;
}
/** Fireweed: the first flowers back on the ash. */
function fireweed(seed) {
  const p = new Pic(18, 26); const r = rng(seed);
  for (const x0 of [3, 8, 13]) {
    const h = 15 + Math.floor(r() * 9); const lean = (r() - 0.5) * 0.25;
    for (let k = 0; k < h; k += 1) {
      const x = Math.round(x0 + lean * k); const y = 25 - k;
      p.set(x, y, C(k % 4 === 3 ? '#6aa84c' : '#3f7a3a'));
      if (k > h * 0.42) { const c = C(k > h - 3 ? '#ffb0d8' : k % 2 ? '#e64980' : '#f06595'); p.set(x - 1, y, c); p.set(x + 1, y, c); if (k < h - 3 && k % 3 === 0) p.set(x + (k % 2 ? 2 : -2), y, C('#c2255c')); } else if (k % 4 === 1 && k > 2) p.set(x + (k % 8 < 4 ? -1 : 1), y, C('#6aa84c'));
    }
  }
  return p;
}
/** A yucca: a ball of blades, a stalk of pale bells. */
function yucca(seed) {
  const p = new Pic(24, 30); const r = rng(seed); const cx = 12; const by = 29;
  for (let i = 0; i < 13; i += 1) { const a = -Math.PI * (0.04 + (0.92 * i) / 12); const len = 8 + r() * 4; for (let k = 0; k <= len; k += 1) p.set(Math.round(cx + Math.cos(a) * k), Math.round(by - 3 + Math.sin(a) * k * 0.9), C(k > len - 2 ? '#d8e0a0' : i % 2 ? '#7c9c5c' : '#5c8050')); }
  for (let k = 8; k < 27; k += 1) { p.set(cx, by - k, C('#a8a070')); if (k > 15 && k % 2) { const c = C(k % 4 === 1 ? '#fffbe8' : '#f0e6c0'); p.set(cx - 1 - (k % 3 === 0 ? 1 : 0), by - k, c); p.set(cx + 1 + (k % 3 === 1 ? 1 : 0), by - k, c); } }
  p.set(cx, by - 27, C('#fffbe8'));
  return p;
}
/** Kelp in the swell: `ph` is where in its sway it is (0..1). */
function kelp(seed, ph) {
  const p = new Pic(22, 44); const r = rng(seed); const tn = pal('#7ce0b0', '#34a874', '#1c7a5a');
  for (const x0 of [5, 11, 16]) {
    const h = 24 + Math.floor(r() * 18); const q = r() * 6;
    for (let k = 0; k < h; k += 1) {
      const sx = x0 + Math.round(Math.sin(k * 0.2 + q + ph * Math.PI * 2) * 2.4 * (k / h + 0.15)); const y = 43 - k;
      p.set(sx, y, k % 6 < 3 ? tn[1] : tn[2]); p.set(sx + 1, y, tn[2]);
      if (k % 5 === 2 && k > 3) { const d = (k / 5) % 2 < 1 ? -1 : 1; p.set(sx + d * 2 + (d < 0 ? 0 : 1), y, tn[0]); p.set(sx + d * 3 + (d < 0 ? 0 : 1), y - 1, tn[0]); }
    }
  }
  return p;
}
/** A sea anemone: a round foot, arms that wave. */
function anemone(seed, ph, a, b) {
  const p = new Pic(20, 16); const foot = C(a); const arm = C(b);
  for (let i = -4; i <= 4; i += 1) { const sway = Math.sin(ph * Math.PI * 2 + i * 0.8); const len = 8 - Math.abs(i) * 0.6; for (let k = 0; k < len; k += 1) { const x = Math.round(10 + i * 1.6 + (i * 0.25 + sway * 0.9) * (k / len) * 2.2); p.set(x, 10 - k, k > len - 2 ? lit(arm, 0.45) : i % 2 ? arm : lit(arm, -0.14)); } }
  for (let dy = 0; dy < 6; dy += 1) for (let dx = -6; dx <= 6; dx += 1) if ((dx / 6.5) ** 2 + ((dy - 5) / 5.5) ** 2 <= 1) p.set(10 + dx, 10 + dy, dx < -2 ? lit(foot, 0.25) : dx > 3 ? lit(foot, -0.2) : foot);
  return p;
}
/** A pennant on a pole, blowing: `f` 0 or 1. */
function pennant(a, b, f) {
  const p = new Pic(20, 42); const wood = pal('#b08a5c', '#7a5a38');
  for (let y = 2; y < 42; y += 1) { p.set(2, y, wood[0]); p.set(3, y, wood[1]); }
  p.rect(1, 0, 4, 2, C('#ffd43b')); p.set(1, 0, C('#fff3bf'));
  for (let i = 0; i < 14; i += 1) { const dy = Math.round(Math.sin(i * 0.6 + f * Math.PI) * 1.3 * (i / 14)); const half = 5 - Math.floor(i / 3.2); for (let k = -half; k <= half; k += 1) p.set(4 + i, 9 + dy + k, k === -half ? lit(C(a), 0.3) : k === 0 ? C(b) : k === half ? lit(C(a), -0.2) : C(a)); }
  return p;
}
const MUSHROOM = art([
  '....rrrrrr....',
  '..rrRRrrwwrr..',
  '.rrwwrrrrwwrr.',
  'rrrwwrrRRrrrrr',
  'rrrrrrrRRrrwwr',
  '.dddddddddddd.',
  '.....ssss.....',
  '.....sSss.....',
  '....ssSsss....',
  '....ssssss....',
], { r: '#ff8fb4', R: '#ffb6d0', w: '#ffffff', d: '#e06c98', s: '#fff4ea', S: '#f0dcc8' });
const MOONFLAG = art([
  'ggggggggggggg',
  'p.rrrrrRRrrrr',
  'p.rrrrRRrrrrr',
  'p.rwrrrrrRRrr',
  'p.rrrrrrRRrrr',
  'p.rrrRRrrrrrr',
  'p.rrRRrrrrwrr',
  'p.rrrrrrrrrrr',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
  'p............',
], { g: '#c8cce4', p: '#9a9ec4', r: '#e03131', R: '#fa5252', w: '#ffffff' });

/** A prop's picture or pictures: (K: the hill's backdrop, v: which of three, s: a seed). */
const PROPS = {
  pine: (K, v, s) => pineTree(20 + v * 3, 50 + v * 9, s, { leaf: PINE, trunk: BARK }, { snow: K.snowy }),
  spruce: (K, v, s) => pineTree(19 + v * 3, 52 + v * 10, s, { leaf: SPRUCE, trunk: DARKBARK }, { snow: K.snowy }),
  iceblock: (K, v, s) => pineTree(13 + v, 28 + v * 5, s, { leaf: SPRUCE, trunk: DARKBARK }, { snow: true }), // a young spruce
  oak: (K, v, s) => (K.winter ? bareTree(42, 50 + v * 5, s, pal('#8a6a54', '#4a3428'), { snow: true, depth: 4 }) : crownTree(38 + v * 5, 50 + v * 6, s, { leaf: leafOf(K), trunk: BARK })),
  bush: (K, v, s) => dots(crownTree(22 + v * 4, 13 + v * 2, s, { leaf: leafOf(K), trunk: BARK }, { crown: 1, trunk: 0 }), K.winter ? [] : ['#ff6b6b', '#ffd43b', '#ffffff'], s),
  hay: (K, v, s) => pineTree(12 + v, 40 + v * 6, s, { leaf: pal('#74b460', '#488e4c', '#317242', '#235838', '#18402c'), trunk: BARK }, { tiers: 1, snow: K.snowy }), // a clipped cypress
  banner: (K, v) => ({ pics: frames(2, (f) => pennant(...[['#e64980', '#ffd43b'], ['#7048e8', '#ffd43b'], ['#1c7ed6', '#ffffff']][v], f * 2)), fps: 3 }),
  wall(K, v) { // a stretch of old wall, ivy on it
    const p = new Pic(38, 26); const st = pal('#dfe3ea', '#b4bac6', '#8a90a2', '#5e6478');
    tower(p, 2, 26, 30 + v * 2, 21, st, null);
    for (let x = 2; x < 13 + v * 3; x += 1) { const len = 3 + Math.floor(h2(x, v, 3) * 9); for (let k = 0; k < len + 5; k += 1) if (h2(x, k, 4) < 0.8) p.set(x, 4 + k, (K.winter ? FROST : GREENS)[1 + Math.floor(h2(x, k, 5) * 3.4)]); }
    if (K.snowy) for (let x = 2; x < 32 + v * 2; x += 1) for (let y = 0; y < 6; y += 1) if (p.on(x, y)) { p.set(x, y, [255, 255, 255]); break; }
    return p;
  },
  palm: (K, v, s) => palmTree(42, 56 + v * 8, s, { leaf: PALM, trunk: pal('#b8865a', '#7a5438') }, v === 1 ? -0.24 : 0.22),
  grass(K, v, s) { const p = new Pic(24, 15); reeds(p, 3, 14, 7 + v, 12, s, pal('#8a9a4c', '#a8b860', '#d0d890', '#c8a060')); return p; },
  shell(K, v) { const p = new Pic(16, 5); p.stamp(SHELL, 1 + v, 2); p.stamp(STARFISH, 9, 1, v === 1); return { pics: [p], sink: 0 }; },
  coral(K, v, s) { const p = new Pic(34, 26); const r = rng(s); coralAt(p, 10, 25, r); coralAt(p, 23, 25, r); return p; },
  kelp: (K, v, s) => ({ pics: frames(6, (f) => kelp(s, f)), fps: 4 }),
  anemone: (K, v, s) => ({ pics: frames(6, (f) => anemone(s, f, ...[['#f06595', '#ffc9de'], ['#ff922b', '#ffe066'], ['#9775fa', '#e5dbff']][v])), fps: 5 }),
  steam: (K, v, s) => bareTree(30, 38 + v * 6, s, pal('#5a4440', '#1e1416'), { depth: 4 }), // a tree the ash killed
  deadtree: (K, v, s) => bareTree(30, 38 + v * 6, s, pal('#5a4440', '#1e1416'), { depth: 4 }),
  rock: (K, v, s) => (K.id === 'bg-volcano' ? fireweed(s) : K.id === 'bg-west' ? yucca(s) : crownTree(18 + v * 3, 11 + v, s, { leaf: K.snowy ? FROST : GREENS, trunk: BARK }, { crown: 1, trunk: 0 })),
  fern: (K, v, s) => fern(s, K.id === 'bg-volcano' ? pal('#a8d070', '#5c9a48', '#34703a') : pal('#b0e45a', '#4cb04a', '#1f7a3c'), 26 + v * 3, 16 + v),
  kapok: (K, v, s) => crownTree(42 + v * 5, 74 + v * 8, s, { leaf: JUNGLE, trunk: pal('#a08a6c', '#5c4a38') }, { crown: 0.46, trunk: 0.1 }),
  vine: (K, v, s) => dots(crownTree(22 + v * 3, 14 + v, s, { leaf: JUNGLE, trunk: BARK }, { crown: 1, trunk: 0 }), ['#ff6b6b', '#f783ac', '#ffd43b'], s, 0.09), // a bush in flower
  saguaro: (K, v, s) => saguaro(38 + v * 8, s, pal('#8cc078', '#4c9458', '#2e6c44'), v ? C('#fff3bf') : null),
  sagebrush: (K, v, s) => crownTree(18 + v * 3, 10 + v, s, { leaf: pal('#e0dcb4', '#bcbc90', '#989c70', '#747c54', '#545c3c'), trunk: BARK }, { crown: 1, trunk: 0 }),
  ponderosa: (K, v, s) => pineTree(21 + v * 3, 58 + v * 11, s, { leaf: PONDER, trunk: pal('#c87c58', '#7a4438') }, { snow: K.snowy }), // (its bark is orange, and smells of vanilla)
  cottonwood: (K, v, s) => (K.winter ? bareTree(40, 48 + v * 5, s, pal('#c8b094', '#8c6852'), { snow: true, depth: 4 }) : crownTree(38 + v * 5, 48 + v * 6, s, { leaf: K.season === 'autumn' ? COTTONGOLD : COTTON, trunk: pal('#d0b490', '#8c6852') })),
  juniper: (K, v, s) => dots(crownTree(25 + v * 4, 21 + v * 3, s, { leaf: pal('#b8d0a0', '#86a87c', '#5e8a68', '#426c58', '#2c4e46'), trunk: pal('#9c7a62', '#5a3e38') }, { crown: 0.84, trunk: 0.12 }), K.winter ? ['#ffffff'] : ['#8a9cd0', '#b4c0e8'], s, K.winter ? 0.2 : 0.07), // blue berries, or a little snow
  crystal(K, v) { const p = new Pic(26, 30); const t = pal('#ffffff', '#c8f4ff', '#3bc9db', '#1c7c94'); p.stamp(crystal(4, 16 + v * 2, t, -0.25), 2, 14 - v * 2); p.stamp(crystal(5, 13, t, 0.3), 15, 17); p.stamp(crystal(6, 27 - v * 3, t), 9, 3 + v * 3); return p; },
  flag: () => MOONFLAG,
  dish: () => DISH,
  cloud: (K, v, s) => ({ pics: [cloudPic(28 + v * 6, 10 + v * 2, s, pal('#ffffff', '#ffe6f1', '#ffc4dd', '#f79ac0'))], lift: 40 + v * 6 }),
  lollipop: (K, v, s) => lollipop(9 + v, 18 + v * 5, ...[['#ff6b6b', '#ffffff'], ['#4dabf7', '#fff3bf'], ['#b197fc', '#ffe3f1']][v], s),
  mushroom: () => MUSHROOM,
  star: (K, v) => ({ pics: frames(2, (f) => { const p = new Pic(9, 9); const c = C(f ? '#fff3bf' : '#ffd43b'); const n = f ? 4 : 3; for (let k = -n; k <= n; k += 1) { p.set(4 + k, 4, c); p.set(4, 4 + k, c); } p.rect(3, 3, 3, 3, c); p.set(4, 4, [255, 255, 255]); return p; }), fps: 2, lift: 50 + v * 8, haze: 0 }),
  planet(K, v) { const p = new Pic(24, 14); const ring = (front) => { for (let a = 0; a < 6.3; a += 0.05) if ((Math.sin(a) > 0) === front) p.set(Math.round(12 + Math.cos(a) * 11), Math.round(7 + Math.sin(a) * 2.6 - Math.cos(a) * 1.2), C('#ffe066')); }; ring(false); orb(p, 12, 7, 5, [pal('#e5dbff', '#b197fc', '#845ef7', '#5f3dc4'), pal('#c8f4ff', '#66d9e8', '#22b8cf', '#0c8599'), pal('#ffe3f1', '#f783ac', '#e64980', '#a61e4d')][v]); ring(true); return { pics: [p], lift: 56 + v * 6, haze: 0.1 }; },
  comet(K, v) { const p = new Pic(22, 13); for (let i = 1; i < 18; i += 1) { const y = 2 + Math.round(i * 0.55); if (bayer(i, y) < 1.15 - i / 17) { p.set(20 - i, y, C(i < 6 ? '#fff3bf' : i < 12 ? '#d0bfff' : '#9775fa')); if (i < 12) p.set(20 - i, y + 1, C(i < 5 ? '#ffe066' : '#b197fc')); } } p.rect(19, 1, 3, 3, [255, 255, 255]); p.set(20, 0, C('#fff3bf')); p.set(20, 4, C('#fff3bf')); return { pics: [p], lift: 54 + v * 8, haze: 0 }; },
};

// the Florida Keys' own scenery
const PELICAN = [art([
  '......www.........',
  '.....wwyww........',
  '.....wkyww........',
  '.....ooowwn.......',
  '....ooooewn.......',
  '...oooo.wwn.......',
  '..ooooo.enn.......',
  '..oooo..ewnnbbb...',
  '...oo...enbbbbbbb.',
  '........nbblbbllbb',
  '........nbbblbblbb',
  '........nnbbblbbd.',
  '.........nnbbbddd.',
  '..........nnddd...',
  '...........f.f....',
], { w: '#fffaf0', W: '#e8dcd4', y: '#ffe08a', k: '#2c2140', o: '#f0b06c', e: '#e4d8d0', n: '#6c4a48', b: '#a48478', l: '#cdb0a0', d: '#6a5464', f: '#4a4058' }), art([
  '......www.........',
  '.....wwyww........',
  '.....wkyww........',
  '.oooooowwwn.......',
  'oooooooewwn.......',
  '........wwn.......',
  '.......enn........',
  '........ewnnbbb...',
  '........enbbbbbbb.',
  '........nbblbbllbb',
  '........nbbblbblbb',
  '........nnbbblbbd.',
  '.........nnbbbddd.',
  '..........nnddd...',
  '...........f.f....',
], { w: '#fffaf0', W: '#e8dcd4', y: '#ffe08a', k: '#2c2140', o: '#f0b06c', e: '#e4d8d0', n: '#6c4a48', b: '#a48478', l: '#cdb0a0', d: '#6a5464', f: '#4a4058' })];
const DIGIT = { 4: ['1.1', '1.1', '111', '..1', '..1'], 5: ['111', '1..', '111', '..1', '111'], 3: ['111', '..1', '111', '..1', '111'], 1: ['.1.', '11.', '.1.', '.1.', '111'] };
/** A flamingo standing on one leg, or bending to look for shrimps. f: where it is in its round. */
function flamingo(v, f) {
  const p = new Pic(30, 42); const P = pal('#ffe0e4', '#ff9cac', '#f4708c', '#c84a78'); const down = f > 0.55; const foot = 41;
  const leg = (x, kink) => { for (let y = 26; y <= foot; y += 1) p.set(x + (kink && y > 32 ? Math.min(3, y - 32) : 0), y > 35 && kink ? 35 : y, y % 6 === 2 ? P[3] : C('#f08ca0')); };
  leg(17, false); leg(20, v !== 1); p.set(16, foot, P[3]); p.set(15, foot, P[3]);
  for (let y = 15; y <= 27; y += 1) for (let x = 11; x <= 28; x += 1) { const e = ((x - 18.5) / 8.6) ** 2 + ((y - 21) / 5.4) ** 2; if (e > 1) continue; const l = (x - 18.5) * 0.05 + (y - 21) * 0.17; p.set(x, y, l < -0.45 ? P[0] : l < 0.15 ? P[1] : l < 0.7 ? P[2] : P[3]); }
  for (let k = 0; k < 4; k += 1) { p.set(24 + k, 19 + k, P[2]); p.set(24 + k, 20 + k, P[3]); p.set(16 + k * 2, 21 + (k >> 1), P[2]); p.set(17 + k * 2, 22 + (k >> 1), P[3]); } p.set(27, 24, C('#3c3050')); p.set(26, 24, C('#3c3050'));
  const pts = down ? [[12, 20], [8, 18], [5, 21], [5, 27], [6, 33]] : [[12, 20], [9, 17], [11, 12], [12, 7], [9, 4]];
  for (let i = 0; i < pts.length - 1; i += 1) { p.line(...pts[i], ...pts[i + 1], P[1], 3); } for (let i = 0; i < pts.length - 1; i += 1) p.line(...pts[i], ...pts[i + 1], P[0]);
  const [hx, hy] = pts[4]; if (down) { p.rect(hx - 1, hy - 1, 4, 4, P[1]); p.set(hx, hy, C('#2c2140')); p.rect(hx - 1, hy + 3, 3, 2, C('#fff0e0')); p.rect(hx - 2, hy + 5, 3, 2, C('#2c2140')); } else { p.rect(hx - 1, hy - 1, 5, 4, P[1]); p.set(hx, hy - 1, P[0]); p.set(hx + 1, hy, C('#2c2140')); p.rect(hx - 4, hy + 1, 3, 2, C('#fff0e0')); p.rect(hx - 5, hy + 2, 2, 3, C('#2c2140')); }
  return p;
}
Object.assign(PROPS, {
  coconut(K, v, s) { // a coconut palm heavy with nuts
    const p = palmTree(48, 62 + v * 9, s, { leaf: KEYPALM, trunk: pal('#d4b090', '#8c6a58') }, v === 1 ? -0.3 : 0.26, 3);
    let tx = 24; for (let x = 0, best = 0; x < p.w; x += 1) { let n = 0; for (let y = 0; y < 26; y += 1) if (p.on(x, y)) n += 1; if (n > best) { best = n; tx = x; } } const ty = Math.round(Math.min(48 * 0.48, p.h * 0.42) * 0.75) + 2;
    [[-3, 0], [2, 1], [-1, 3]].forEach(([dx, dy]) => orb(p, tx + dx, ty + dy, 2.4, pal('#d8c070', '#a87c48', '#6c4a3c'))); return p;
  },
  seagrape(K, v, s) { // round leaves with red veins, grapes hanging under them
    const w = 30 + v * 5; const h = 19 + v * 2; const p = new Pic(w, h + 2); const r = rng(s); const g = pal('#d8ec8c', '#98cc5c', '#58a450', '#387c4c', '#285c44');
    p.stamp(crownTree(w - 4, h - 3, s, { leaf: g, trunk: BARK }, { crown: 1, trunk: 0 }), 2, 5);
    for (let i = 0; i < 24; i += 1) { const a = r() * Math.PI; const q = Math.sqrt(r()); const x = w / 2 + Math.cos(a) * q * (w / 2 - 4); const y = h - 1 - Math.sin(a) * q * (h - 6); const L = clamp((x / w) * 0.6 + (y / h) * 0.8, 0, 1); const c = g[clamp(Math.floor(L * 3.2), 0, 3)]; const rd = 2.4; for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const e = dx * dx + dy * dy; if (e <= rd * rd) p.set(x + dx, y + dy, dx + dy < -2 ? lit(c, 0.3) : e > 4 && dx + dy > 1 ? g[4] : c); } p.set(x, y, C('#e87c6c')); p.set(x + 1, y + 1, C('#e87c6c')); }
    for (let i = 0; i < 3 + v; i += 1) { const x = 6 + Math.floor(r() * (w - 12)); const y = h - 7 + Math.floor(r() * 2); for (let q = 0; q < 6; q += 1) { p.set(x + (q % 2), y + q, q % 2 ? C('#8c4a9c') : C('#c484cc')); p.set(x + 1 - (q % 2) * 2, y + q, C('#6a3a80')); } }
    return p;
  },
  flamingo: (K, v) => ({ pics: frames(8, (f) => flamingo(v, (f + v * 0.3) % 1)), fps: 1.6, sink: 2, haze: 0.08 }),
  pelicanpost(K, v) { // a brown pelican on an old post, tucking its beak in and looking out again
    const h = 24 + v * 5; return { pics: frames(6, (f) => { const p = new Pic(20, h + 15); const wd = pal('#d8c0a8', '#a48878', '#6c5864'); for (let y = 14; y < h + 15; y += 1) for (let x = 9; x < 16; x += 1) p.set(x, y, y === 14 ? wd[0] : x < 11 ? wd[0] : x > 13 ? wd[2] : (x + (y >> 3)) % 3 && h2(x, y >> 2, 7) > 0.2 ? wd[1] : wd[2]); for (const y of [20, 21, h + 5]) p.rect(9, y, 7, 1, C(y === 21 ? '#c49a5c' : '#f4dca0')); p.stamp(PELICAN[f > 0.6 ? 1 : 0], 0, 0); return p; }), fps: 1, haze: 0.1 };
  },
  bridgelamp(K, v) { // an old iron lamp, its arm out over the road
    const h = 58 + v * 4; const p = new Pic(24, h); const m = pal('#a8c4c0', '#5c8490', '#34546c'); for (let y = 6; y < h; y += 1) { p.set(4, y, m[0]); p.set(5, y, m[1]); p.set(6, y, m[2]); } for (let i = 0; i < 14; i += 1) { const y = 2 + Math.round((1 - Math.sin(Math.min(1, i / 9) * 1.57)) * 5); p.set(5 + i, y, m[0]); p.set(5 + i, y + 1, m[2]); } p.rect(3, h - 7, 5, 7, m[1]); p.rect(3, h - 7, 1, 7, m[0]); p.rect(7, h - 7, 1, 7, m[2]);
    p.rect(15, 3, 7, 2, m[1]); p.rect(14, 5, 9, 1, m[2]); p.rect(16, 6, 5, 2, C('#fff3bf')); p.rect(17, 8, 3, 1, C('#ffe08a')); return { pics: [p], haze: 0.1 };
  },
  seamark(K, v) { // a green mile sign: the Seven Mile Bridge runs from about mile 47 to mile 40
    const p = new Pic(15, 34); const n = ['45', '43', '41'][v]; const a = C('#fffaf0'); p.rect(6, 14, 1, 20, C('#e4e4f0')); p.rect(7, 14, 2, 20, C('#8c8ca8')); p.rect(0, 0, 15, 15, a); p.rect(1, 1, 13, 13, C('#2c9468')); p.rect(1, 1, 13, 1, C('#58bc88')); p.rect(1, 13, 13, 1, C('#1c6c54'));
    [...n].forEach((d, i) => DIGIT[d].forEach((row, y) => [...row].forEach((q, x) => { if (q === '1') p.set(4 + i * 4 + x, 5 + y, a); }))); return { pics: [p], haze: 0.06 };
  },
});
// Buccaneer Bay's scenery
Object.assign(PROPS, {
  pirpalm: (K, v, s) => palmTree(50, 64 + v * 9, s, { leaf: PIRPALM, trunk: pal(PR.tar[6], PR.tar[3]) }, v === 1 ? -0.3 : 0.26, 3),
  junglebush: (K, v, s) => dots(crownTree(26 + v * 4, 16 + v * 2, s, { leaf: PIRLEAF, trunk: BARK }, { crown: 1, trunk: 0 }), [PR.red[3], PR.red[4], PR.gold[3]], s, 0.08), // hibiscus
  skullrock: (K, v) => skullRock(50 + v * 6, 48 + v * 6),
  lanternpost(K, v) { // a ship's lantern on a crooked post, its flame jumping
    const h = 46 + v * 5; const T = PR.tar.map(C); const I = PR.iron.map(C); const L = PR.lit.map(C); const lean = [2, -1, 1][v];
    return { pics: frames(4, (f) => {
      const p = new Pic(26, h); const q = Math.round(f * 4);
      for (let y = 3; y < h; y += 1) { const x = 6 + Math.round((1 - y / h) * lean); p.set(x, y, T[6]); p.set(x + 1, y, h2(1, y >> 2, v) < 0.3 ? T[3] : T[5]); p.set(x + 2, y, T[4]); p.set(x + 3, y, T[2]); }
      const x0 = 6 + lean; for (let i = 0; i < 13; i += 1) { p.set(x0 + i, 5, T[6]); p.set(x0 + i, 6, T[3]); } for (let i = 0; i < 6; i += 1) p.set(x0 + 3 + i, 12 - i, T[4]); // the arm and its brace
      const lx = x0 + 8; p.set(lx + 2, 7, I[3]); p.set(lx + 2, 8, I[2]); p.rect(lx, 9, 6, 1, I[2]); p.rect(lx - 1, 10, 8, 1, I[3]); p.rect(lx - 1, 20, 8, 1, I[1]); p.rect(lx, 21, 6, 1, I[2]);
      for (let y = 11; y < 20; y += 1) { p.set(lx - 1, y, I[3]); p.set(lx + 6, y, I[1]); for (let i = 0; i < 6; i += 1) { const d = Math.hypot(i - 2.5, (y - 15.5) * 0.7); p.set(lx + i, y, d < 1.4 + (q % 2) * 0.4 ? L[2] : d < 2.8 ? L[1] : L[0]); } p.set(lx + 3, y, y % 9 === 2 ? I[2] : p.get(lx + 3, y)); }
      p.set(lx + 2 + (q === 1 ? 1 : 0), 13, C('#ffffff'));
      for (let y = 22 + v * 2; y < 27 + v * 2; y += 1) for (let i = 0; i < 4; i += 1) p.set(6 + i + Math.round((1 - y / h) * lean), y, C(PR.sail[(y + i) % 3 ? 3 : 1])); // rope round the post
      return p;
    }), fps: 6, haze: 0.05 };
  },
  ropepost(K, v) { // two old posts with a rope slung between them
    const w = 62; const h = 30; const p = new Pic(w, h); const T = PR.tar.map(C); const S = PR.sail.map(C);
    for (const [x, top] of [[4, 5 + v], [w - 11, 4]]) { for (let y = top; y < h; y += 1) for (let i = 0; i < 6; i += 1) p.set(x + i, y, y === top ? T[7] : i < 1 ? T[6] : i > 4 ? T[2] : h2(i, y >> 2, x) < 0.24 ? T[3] : i > 2 ? T[4] : T[5]); for (let y = top + 4; y < top + 8; y += 1) for (let i = -1; i < 7; i += 1) p.set(x + i, y, S[(i + y) % 3 ? (i > 4 ? 1 : 3) : 0]); }
    for (let k = 0; k <= 44; k += 1) { const x = 9 + k; const y = Math.round(10 + (9 + v * 2) * (1 - ((k - 22) / 22) ** 2)); p.set(x, y, S[k % 3 ? 4 : 2]); p.set(x, y + 1, S[k % 3 === 1 ? 0 : 2]); p.set(x, y + 2, S[0]); }
    return { pics: [p], haze: 0.1 };
  },
});
/** How much of the next hill's haze the scenery takes. */
const HAZE = 0.2;

/** The kinds of scenery this file can paint (a hill's props are among them). */
export const PROP_KINDS = Object.keys(PROPS);

function paintProp(B, kind, v) {
  const made = (PROPS[kind] || PROPS.bush)(B, v, 11 + v * 37 + kind.length * 101);
  const it = made instanceof Pic ? { pics: [made] } : Array.isArray(made) ? { pics: made } : made;
  const tint = C(B.tint); const k = it.haze ?? HAZE;
  const hazed = (src) => { // (a copy: some of these pictures are shared)
    const p = new Pic(src.w, src.h); p.d.set(src.d);
    for (let i = 0; i < p.d.length; i += 4) if (p.d[i + 3]) { p.d[i] += (tint[0] - p.d[i]) * k; p.d[i + 1] += (tint[1] - p.d[i + 1]) * k; p.d[i + 2] += (tint[2] - p.d[i + 2]) * k; }
    return p.canvas();
  };
  return { pics: it.pics.map(hazed), fps: it.fps || 4, sink: it.sink ?? 4, lift: it.lift || 0 };
}

/**
 * Draws one of a hill's props (HILLS[id].props) on a view in fine pixels: the middle of its foot
 * at (x, y), a little way into the ground. B: from paintHill; n: which one along the hill it is
 * (it picks one of three of its kind, and where a thing that moves is in its round).
 */
export function drawHillProp(ctx, B, kind, n, x, y, t) {
  const v = ((n % 3) + 3) % 3; const key = `${kind}:${v}`;
  let it = B.props.get(key);
  if (!it) { it = paintProp(B, kind, v); B.props.set(key, it); }
  const pic = it.pics.length > 1 ? it.pics[(((Math.floor(t * it.fps) + n) % it.pics.length) + it.pics.length) % it.pics.length] : it.pics[0];
  ctx.drawImage(pic, Math.round(x - pic.width / 2), Math.round(y - pic.height - it.lift + it.sink));
}

// ---------- the hill itself ----------
// What the riders' own hill is made of, seen from the side: its top line, the turf or snow or
// sand under it, the earth in layers below. One picture SP wide that joins itself; the games
// draw it a column at a time, each column hung from the hill's top line there.

const SP = 1024; const SUP = 8; const SH = 216; // fine pixels: its width, the rows above the top line, its height
const RAINBOW = pal('#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa');

/** What each kind of ground adds: (S) => void, S: { p, N, r, edge, fill, deep, set(x, d, c): d rows under the top line }. */
const SLOPES = {
  // grass: blades along the top, a flower here and there, roots in the earth under it
  grass(S) {
    const { edge, fill, deep } = S; const hi = lit(edge, 0.28);
    for (let x = 0; x < SP; x += 1) {
      const n = h2(x, 1, 3); const tall = n < 0.12 ? 3 : n < 0.5 ? 2 : n < 0.85 ? 1 : 0;
      for (let k = 1; k <= tall; k += 1) S.set(x, -k, k === tall ? hi : edge);
      if (h2(x, 2, 3) < 0.3) S.set(x, 4 + Math.floor(h2(x, 3, 3) * 5), mixc(edge, fill, 0.5)); // blades lying over the edge
      if (h2(x, 4, 3) < 0.05) for (let k = 0; k < 4 + Math.floor(h2(x, 5, 3) * 8); k += 1) S.set(x + (k % 3 === 2 ? 1 : 0), 12 + k, mixc(fill, deep, 0.6)); // a root
    }
    const fl = pal('#ffffff', '#ffd43b', '#ff8fa3', '#b197fc');
    if (!S.snowy && S.kind === 'grass') for (let x = 9; x < SP - 4; x += 14 + Math.floor(S.r() * 40)) { const c = fl[Math.floor(S.r() * fl.length)]; S.set(x, -3, c); S.set(x + 1, -3, c); S.set(x, -4, lit(c, 0.3)); S.set(x, -2, C('#2f8a3c')); S.set(x, -1, C('#2f8a3c')); }
  },
  // fallen leaves: grass under a litter of red and gold
  leaves(S) {
    SLOPES.grass(S);
    const lf = pal('#d9480f', '#ffd43b', '#f08c00', '#a8421a');
    for (let x = 0; x < SP; x += 1) { if (h2(x, 6, 5) < 0.3) S.set(x, Math.floor(h2(x, 7, 5) * 4) - 1, lf[Math.floor(h2(x, 8, 5) * lf.length)]); if (h2(x, 9, 5) < 0.2) S.set(x, 5 + Math.floor(h2(x, 10, 5) * 16), lf[Math.floor(h2(x, 11, 5) * lf.length)]); }
  },
  // snow: a soft top that drifts, blue hollows, wind-packed layers
  snow(S) {
    const { N, edge, fill } = S;
    for (let x = 0; x < SP; x += 1) {
      if (N(x, 0, 18, 21) > 0.62) S.set(x, -1, edge);
      if (N(x, 0, 9, 22) > 0.72) S.set(x, 5 + Math.floor(h2(x, 1, 7) * 3), mixc(edge, fill, 0.7)); // a hollow's shade
      for (const d of [14, 25]) if (N(x, d, 30, 23) > 0.45 && h2(x >> 1, d, 7) < 0.8) S.set(x, d + Math.round(2 * N(x, d, 40, 24)), mixc(fill, edge, 0.55));
    }
  },
  // glacier ice: snow on top, blue ice under it with cracks running down
  glacier(S) {
    SLOPES.snow(S);
    const { r, edge, deep } = S;
    for (let x = 14; x < SP - 14; x += 26 + Math.floor(r() * 60)) { let cx = x; const len = 16 + Math.floor(r() * 40); const dir = r() < 0.5 ? -1 : 1; for (let k = 0; k < len; k += 1) { if (h2(k, x, 5) < 0.4) cx += dir; S.set(cx, 30 + k, k % 5 === 4 ? deep : mixc(edge, deep, 0.25)); } }
  },
  // sand: ripples the wind left, a pebble or two
  sand(S) {
    const { N, fill, deep, edge } = S;
    for (let x = 0; x < SP; x += 1) for (const d of [6, 12, 19, 27]) { const y = d + Math.round(2.4 * N(x, d, 34, 31)); if (N(x, d, 22, 32) > 0.4) S.set(x, y, mixc(fill, deep, 0.35)); else if (N(x, d, 22, 32) < 0.2) S.set(x, y - 1, mixc(fill, edge, 0.5)); }
  },
  // slickrock: old sand dunes turned to stone, their slanted layers still showing; a weed in a crack
  slickrock(S) {
    const { N, r, fill, deep, edge } = S;
    for (let x = 0; x < SP; x += 1) for (let d = 5; d < 44; d += 1) {
      const set0 = Math.floor((d + 5 * N(x, 0, 90, 33)) / 13); const lean = set0 % 2 ? 0.42 : -0.3; // each old dune slants its own way
      const v = (((d - x * lean + set0 * 5) % 6) + 6) % 6; const cut = (d + 5 * N(x, 0, 90, 33)) % 13 < 1;
      if (cut) S.set(x, d, mixc(fill, deep, 0.55)); else if (v < 1 && N(x, d, 26, 34) > 0.28) S.set(x, d, mixc(fill, d < 24 ? edge : deep, d < 24 ? 0.6 : 0.3));
    }
    for (let x = 16; x < SP - 16; x += 50 + Math.floor(r() * 110)) { const n = 3 + Math.floor(r() * 3); for (let i = 0; i < n; i += 1) for (let k = 0; k < 2 + (i % 2) * 2; k += 1) S.set(x + i * 2 + (k > 1 ? 1 : 0), -k, k % 2 ? C('#b0c86a') : C('#648648')); if (r() < 0.4) { S.set(x + 2, -5, C('#f06aa0')); S.set(x + 3, -5, C('#ffc9de')); } }
  },
  seafloor(S) {
    SLOPES.sand(S);
    const { r } = S;
    for (let x = 12; x < SP - 12; x += 40 + Math.floor(r() * 90)) { const sh = r() < 0.5 ? SHELL : STARFISH; S.p.stamp(sh, x, SUP - sh.h + 1); }
  },
  // ash: cinders, light and dark, and lumps of pumice
  ash(S) {
    const { edge, deep, fill } = S;
    for (let x = 0; x < SP; x += 1) for (let d = 4; d < 30; d += 1) { const n = h2(x, d, 41); if (n < 0.07) S.set(x, d, mixc(fill, deep, 0.6)); else if (n > 0.95) S.set(x, d, mixc(fill, edge, 0.5)); }
  },
  // mud: a wet shine on top, runs and pebbles under it
  mud(S) {
    const { N, r, edge, fill, deep } = S;
    for (let x = 0; x < SP; x += 1) { if (N(x, 0, 12, 51) > 0.6) S.set(x, 1, lit(edge, 0.45)); if (N(x, 0, 7, 52) > 0.74) S.set(x, 5 + Math.floor(h2(x, 2, 5) * 4), mixc(fill, deep, 0.5)); }
    for (let x = 6; x < SP - 6; x += 18 + Math.floor(r() * 50)) { const len = 5 + Math.floor(r() * 12); for (let k = 0; k < len; k += 1) S.set(x, 4 + k, k === len - 1 ? lit(edge, 0.3) : mixc(edge, fill, 0.5)); } // a run of wet mud
  },
  // moon dust: fine grit, little craters in the top
  dust(S) {
    const { r, edge, fill, deep } = S;
    for (let x = 0; x < SP; x += 1) for (let d = 4; d < 28; d += 1) { const n = h2(x, d, 61); if (n < 0.05) S.set(x, d, mixc(fill, deep, 0.5)); else if (n > 0.96) S.set(x, d, edge); }
    for (let x = 12; x < SP - 12; x += 30 + Math.floor(r() * 70)) { const w = 3 + Math.floor(r() * 5); for (let i = -w; i <= w; i += 1) { S.set(x + i, 0, Math.abs(i) === w ? lit(edge, 0.3) : mixc(fill, deep, 0.5)); if (Math.abs(i) < w - 1) S.set(x + i, 1, deep); } }
  },
  // the rainbow slide: its six stripes under a sugar top
  rainbow(S) {
    for (let x = 0; x < SP; x += 1) { RAINBOW.forEach((c, i) => { S.set(x, 4 + i * 2, c); S.set(x, 5 + i * 2, h2(x >> 1, i, 71) < 0.12 ? lit(c, 0.4) : c); }); if (h2(x, 1, 72) < 0.06) S.set(x, 18 + Math.floor(h2(x, 2, 72) * 14), [255, 255, 255]); }
  },
  // stardust: gold that glitters
  stardust(S) {
    const { edge, fill, deep } = S;
    for (let x = 0; x < SP; x += 1) for (let d = 3; d < 60; d += 1) { const n = h2(x, d, 81); if (n > 0.988) S.set(x, d, [255, 255, 255]); else if (n > 0.94) S.set(x, d, d < 26 ? lit(edge, 0.4) : mixc(deep, fill, 0.6)); }
  },
};

// old ship planks: a deck of thick boards end to end, pegged down on beams, props going down into the jungle earth
SLOPES.planks = (S) => {
  const { N, r } = S; const T = PR.tar.map(C); const g = [PR.leaf[5], PR.leaf[4], PR.leaf[3], PR.leaf[2]].map(C); const I = PR.iron.map(C);
  const grain = (x, d, base, seed) => { const n = N(x, d * 7, 26, seed); return T[clamp(base + (n > 0.68 ? 1 : n < 0.3 ? -1 : 0), 0, 7)]; };
  const ends = []; for (let x = 0; x < SP - 30;) { ends.push(x); x += 56 + Math.floor(r() * 44); }
  const at = new Int16Array(SP); ends.forEach((x0, i) => { for (let x = x0; x < (ends[i + 1] ?? SP); x += 1) at[x] = i; });
  for (let x = 0; x < SP; x += 1) {
    const i = at[x]; const x0 = ends[i]; const x1 = ends[i + 1] ?? SP; const tone = [0, 1, 0, -1, 1][i % 5]; const paint = i % 7 === 3; // (a board off a painted ship)
    for (let d = 0; d < 13; d += 1) {
      let c = d < 2 ? T[7] : d === 2 ? T[6] : d === 12 ? T[2] : grain(x, d, 4 + (d < 7 ? 1 : 0) + (tone < 0 ? -1 : 0), 60 + i);
      if (tone > 0 && d > 2 && d < 12) c = mixc(c, T[6], 0.25);
      if (paint && d > 2 && d < 12 && N(x, d * 5, 12, 90) > 0.34) c = d < 7 ? C(PR.red[3]) : C(PR.red[2]);
      if (x === x0) c = T[1]; else if (x === x0 + 1 && d > 1) c = T[6]; else if (x === x1 - 1 && d > 1) c = T[3];
      S.set(x, d, c);
    }
    for (const nx of [x0 + 5, x1 - 6]) if (x === nx || x === nx + 1) { S.set(x, 5, x === nx ? I[4] : I[2]); S.set(x, 6, I[1]); } // pegs
    for (let d = 13; d < 17; d += 1) S.set(x, d, mixc(T[0], T[1], d === 16 ? 0.8 : 0)); // the dark under the deck
    for (let d = 17; d < 27; d += 1) S.set(x, d, d === 17 ? T[5] : d === 26 ? T[1] : grain(x, d, 3, 80)); // the long beam
  }
  // the ends of the cross beams, and the props
  for (let x = 24; x < SP; x += 64) {
    for (let d = 15; d < 25; d += 1) for (let i = -5; i <= 5; i += 1) { const e = Math.hypot(i, (d - 19.5) * 1.1); S.set(x + i, d, e > 5 ? T[1] : i === -5 || d === 15 ? T[7] : Math.floor(e) % 2 ? T[4] : T[5]); }
    for (let d = 27; d < 76; d += 1) { if (bayer(x, d) < (d - 60) / 16) continue; for (let i = -4; i <= 4; i += 1) S.set(x + i, d, i === -4 ? T[5] : i > 2 ? T[1] : grain(x + i * 3, d * 0.2, 3, 85)); if (d > 32 && d < 38) for (let i = -5; i <= 5; i += 1) S.set(x + i, d, C(PR.sail[(i + d) % 3 ? (i > 2 ? 1 : 2) : 0])); }
    for (let k = 0; k < 26; k += 1) for (let i = 0; i < 4; i += 1) { S.set(x + 5 + k, 54 - k + i, i ? T[i > 2 ? 1 : 3] : T[5]); S.set(x - 5 - k, 54 - k + i, i ? T[i > 2 ? 1 : 2] : T[4]); }
  }
  // jungle earth under it: ferns and roots where the light still gets in
  for (let x = 0; x < SP; x += 1) { const y = 74 + Math.round(5 * N(x, 0, 30, 66)); const n = 3 + Math.round(5 * h2(x >> 1, 5, 67)); for (let k = 0; k < n; k += 1) S.set(x, y - k, g[k > n - 2 ? 1 : h2(x, k, 5) < 0.5 ? 2 : 3]); }
  // creepers over the edge, moss in the joints
  for (let x = 6; x < SP - 8; x += 30 + Math.floor(r() * 64)) { let cx = x; const len = 10 + Math.floor(r() * 26); for (let k = 0; k < len; k += 1) { S.set(cx, k, g[k % 4 === 0 ? 1 : 2]); if (k % 4 === 1) { S.set(cx - 1, k, g[0]); S.set(cx - 2, k + 1, g[1]); } if (k % 4 === 3) { S.set(cx + 1, k, g[1]); S.set(cx + 2, k + 1, g[2]); } if (k % 9 === 8) cx += r() < 0.5 ? 1 : -1; } for (let i = -3; i < 4; i += 1) S.set(x + i, h2(i, x, 2) < 0.5 ? -1 : 0, g[Math.abs(i) % 2]); if (r() < 0.3) { S.set(x, -2, C(PR.red[4])); S.set(x + 1, -2, C(PR.red[3])); } }
};

// the old bridge: a worn road, a rail of old train track along it, and arches with the sea behind them (they are cut right out)
SLOPES.bridge = (S) => {
  const { p, N } = S; const st = pal('#fff6e4', '#e8d8c8', '#c8b4b0', '#9c8c9c', '#6c6484', '#48446c'); const road = pal('#b8b0b8', '#8c849c'); const rust = pal('#f0a878', '#c06c54', '#843f50'); const SPAN = SP / 8;
  const cut = (x, y) => { const o = (y * SP + x) * 4; p.d[o] = 0; p.d[o + 1] = 0; p.d[o + 2] = 0; p.d[o + 3] = 0; };
  for (let x = 0; x < SP; x += 1) {
    const u = (x % SPAN) - SPAN / 2 + 0.5; const R = 47; // from the middle of the arch
    for (let y = SUP; y < SH; y += 1) {
      const d = y - SUP; let c;
      if (d < 5) c = d === 0 ? lit(road[0], 0.35) : d < 3 ? (N(x, d, 9, 3) > 0.7 ? lit(road[0], 0.2) : road[0]) : road[1]; // the road
      else if (d < 11) c = d === 5 ? st[0] : d === 10 ? st[4] : x % 32 < 1 ? st[3] : st[1]; // the ledge
      else if (d < 13) c = st[4];
      else {
        const top = 24 + R; const e = d < top ? Math.hypot(u, d - top) : Math.abs(u);
        if (e < R) { const inner = d < top ? Math.hypot(u - 7, d - top + 3) : Math.abs(u - 7); if (inner < R || u > 0) { cut(x, y); continue; } c = inner < R + 3 ? st[4] : st[5]; } // (the inside of the arch, seen a little from the right)
        else if (e < R + 6) { const k = d < top ? Math.floor((Math.atan2(top - d, u) / Math.PI) * 17) : Math.floor(d / 8); c = e > R + 5 ? st[3] : e < R + 1 ? st[0] : k % 2 ? st[1] : mixc(st[1], st[2], 0.6); } // the ring of stones
        else { const n = N(x, d * 1.6, 26, 5); c = n > 0.66 ? st[1] : n < 0.3 ? st[3] : st[2]; if ((d - 13) % 22 === 0) c = st[3]; if (d < 17) c = mixc(c, st[4], 0.5); }
        if (e >= R + 6 && h2(x, 3, 17) < 0.16 && d < 24 + h2(x, 4, 17) * 60) c = mixc(c, rust[1], 0.28); // rust runs down
        if (d > 146) { const w = (d - 146) / 10; c = bayer(x, y) < w ? mixc(C('#3c7c6c'), st[4], 0.4) : c; } // weed where the tide comes
      }
      p.set(x, y, c);
    }
    // the sea at the feet of the arches
    const wl = SH - SUP - 26 + Math.round(2 * (N(x, 0, 14, 8) - 0.5)); for (let d = wl; d < SH - SUP; d += 1) S.set(x, d, d === wl ? C('#f0fffa') : d < wl + 3 ? C('#a4ece0') : bayer(x, d) < (d - wl) / 26 ? C('#147c9c') : C('#24a8bc'));
    // the rail
    if (x % 32 < 2) for (let d = -7; d < 0; d += 1) S.set(x, d, x % 32 ? st[4] : st[1]);
    S.set(x, -8, rust[0]); S.set(x, -7, N(x, 1, 8, 9) > 0.6 ? rust[2] : rust[1]);
    if (h2(x, 1, 19) < 0.03) { S.set(x, 1, road[1]); S.set(x + 1, 2, road[1]); S.set(x + 2, 1, road[1]); } // cracks
  }
};

/**
 * Paints a hill's own ground. hill: from hillFor; o.cols: [top edge, fill, deep] in place of the
 * hill's. Returns { pic, P, H, up, deep }: draw column x of the hill from pic's column
 * (x mod P) * FZ, FZ wide, with the picture's row `up` * FZ on the hill's top line; below its H
 * rows the ground is `deep`. (P, H, up in game pixels.)
 */
export function paintSlope(hill, o = {}) {
  const [edge, fill, deep] = (o.cols || hill.pal.ground).map(C);
  const p = new Pic(SP, SH); const N = loopNoise(SP); const r = rng(53);
  const low = lit(deep, -0.14); const lower = lit(deep, -0.26); const hi = lit(edge, 0.3);
  const snowy = Boolean(hill.snowy); const soft = snowy || hill.surface === 'rainbow' || hill.surface === 'bridge';
  for (let x = 0; x < SP; x += 1) {
    // where the turf gives way to the earth, and the earth's layers
    const w1 = 30 + 12 * (N(x, 0, 70, 1) - 0.5) + 4 * (N(x, 0, 14, 2) - 0.5);
    const wob = 9 * (N(x, 0, 110, 3) - 0.5) + 3 * (N(x, 0, 23, 4) - 0.5);
    for (let y = SUP; y < SH; y += 1) {
      const d = y - SUP; let c;
      if (d === 0) c = hi; else if (d < 4) c = edge;
      else if (d < w1 - 8) { const m = N(x, d * 3.4, 48, 5); /* lighter and darker streaks that run with the slope */ c = d < 10 && bayer(x, y) < ((10 - d) / 10) * 0.55 ? mixc(fill, edge, 0.5) : m > 0.68 ? mixc(fill, edge, 0.16) : m < 0.3 ? mixc(fill, deep, 0.2) : fill; }
      else if (d < w1 + 8) c = bayer(x, y) < (d - (w1 - 8)) / 16 ? deep : fill;
      else {
        const q = d + wob; const band = Math.floor(q / 24); const in24 = q - band * 24;
        c = band % 2 ? mixc(deep, low, 0.55) : deep;
        if (in24 < 1.2 && N(x, band, 16, 6) > 0.3 && !soft) c = low; // a seam between two layers, broken here and there
        else if (in24 < 6 && bayer(x, y) < 0.5 - in24 / 12) c = band % 2 ? deep : mixc(deep, low, 0.55); // (each layer melts into the next)
        if (d > SH - SUP - 40 && bayer(x, y) < (d - (SH - SUP - 40)) / 30) c = lower; // deeper still, the dark
      }
      p.set(x, y, c);
    }
  }
  // stones in the earth
  if (!soft) for (let i = 0; i < 26; i += 1) { const x = 12 + Math.floor(r() * (SP - 24)); const d = 52 + Math.floor(r() * 100); const rx = 2 + r() * 3.4; stoneAt(p, x, SUP + d, rx, rx * (0.55 + r() * 0.3), [lit(deep, 0.34), lit(deep, 0.12), lower], i); }
  const S = { p, N, r, edge, fill, deep, snowy, kind: hill.surface, set: (x, d, c) => p.set(x, SUP + d, c) };
  (SLOPES[hill.surface] || SLOPES.grass)(S);
  return { pic: p.canvas(), P: SP / FZ, H: SH / FZ, up: SUP / FZ, deep: hill.surface === 'bridge' ? '#147c9c' : rgbHex(...lower) };
}
