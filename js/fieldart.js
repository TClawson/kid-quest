// The ball games' pictures (keepy-uppy, hockey, football): what stands behind the field and
// what the field is made of. Painted once for a game, in fine pixels (FZ for each game pixel),
// the way the fishing lakes are (js/lakeart.js).
//
//   the backdrop  the map's sky and far land, the same ones its fishing lake has
//                 (js/lakelooks.js), clouds that drift over them, and a front row that stands
//                 along the field's top edge (a fence, the castle wall, palms on the beach...)
//   the ground    each map's own, and its own rink (js/fieldground.js)
//
// What is played on (lines, nets, boards) and who plays is drawn by the games, on top.
import { vnoise, h2, bayer, rng } from './pixelkit.js';
import { C, mixc, lit, pal, fade, Pic, art, skyFill, cloudPic, ridge, stoneAt, palmTree, pineTree } from './lakekit.js';
import { LOOKS, glow, coralAt, PALM, SPRUCE, seedOf, HUT, SANDCASTLE, STARFISH, DISH, SIGN, SKULL, BOATHOUSE, RACK, CONCHHOUSE, ROOSTER, KEYCAT } from './lakelooks.js';
import { PAR, skyLife, fieldLife } from './lakeart.js';
import { fieldLook } from './fieldlooks.js';
import { groundPic, icePic } from './fieldground.js';

/** Fine pixels for each game pixel. */
export const FZ = 2;
export { PAR };

const WHITE = [255, 255, 255];
const INK = [27, 20, 48];

/** Which of the lakes' looks stands behind a map's fields. */
const KIND = { 'bg-meadow': 'trees', 'bg-castle': 'castle', 'bg-sunset': 'palms', 'bg-ocean': 'sea', 'bg-space': 'moon', 'bg-volcano': 'volcano', 'bg-rainforest': 'jungle', 'bg-fjord': 'fjord', 'bg-west': 'canyon', 'bg-keys': 'keys', 'bg-rainbow': 'rainbow', 'bg-galaxy': 'spires' };

// ---------- little pictures drawn by hand ----------
const PARASOL = art([
  '......rrwwrr......',
  '...rrrrwwwwrrrr...',
  '.wwrrrrwwwwrrrrww.',
  'wwwrrrrwwwwrrrrwww',
  '........pp........',
  '........pp........',
  '........pp........',
  '........pp........',
  '........pp........',
  '..tttttTppTttt....',
  '.tttttTTTTTtttt...',
], { r: '#ff6b6b', w: '#fff4e6', p: '#8a6a4a', t: '#4dabf7', T: '#74c0fc' });
const ROVER = art([
  '.......y......',
  '.......p..dd..',
  '..bbbbbbbbdd..',
  '.bBBBBwwBBb...',
  '.bBBBBwwBBb...',
  '.kk..kk..kk...',
  'kKKkkKKkkKKk..',
  '.kk..kk..kk...',
], { y: '#ffd43b', p: '#8088c0', d: '#dfe4f8', b: '#565c98', B: '#b8c0e8', w: '#74c0fc', k: '#2a2e50', K: '#8a8eb4' });
const WRECK = art([
  '..........m..........',
  '..........m..........',
  '......ssssm..........',
  '......ssssm....m.....',
  '.......sssm....m.....',
  '..........m....m.....',
  '.h........m....m...hh',
  '.hhhhhhhhhhhhhhhhhhh.',
  '..hhhhhhhhhhhhhhhhh..',
  '...hhhHHhhhhHHhhhh...',
  '....hhhhhhhhhhhhh....',
], { m: '#1f5a94', s: '#2a6aa8', h: '#1f5a94', H: '#123a6a' });
const WHALE = art([
  '..............wwwwww.........',
  '..........wwwwwwwwwwww.......',
  'w.......wwwwwwwwwwwwwwww.....',
  'ww....wwwwwwwwwwwwwwwwkwww...',
  '.wwwwwwwwwwwwwwwwwwwwwwwwww..',
  '..wwwwwwwwwwwwwwwwwwwwwwww...',
  '.ww...wwwwwwwwwwwwwwwwww.....',
  'w.........wwww...............',
], { w: '#2a6eb4', k: '#123a6a' });
const FISH = (a, b) => art(['..aaa...', 'a.aaaak.', 'aabbbbb.', 'a.aaaa..', '..aa....'], { a, b, k: '#123a6a' });
const BANNER = (a, b) => art([
  'pppppppp',
  '.aaaaaa.',
  '.aAaaAa.',
  '.aaggaa.',
  '.agGGga.',
  '.aaggaa.',
  '.aAaaAa.',
  '.aaaaaa.',
  '.aaaaaa.',
  '.aa..aa.',
  '.a....a.',
], { p: '#6a4a2e', a, A: b, g: '#fcc419', G: '#fff3bf' });

// ---------- what stands behind each map's fields ----------
// A map's lake look paints most of it (its sky, back(A) and far(A), with A.dry set: no water).
// What a field wants of its own is here: back / far in place of the lake's, edge(A) after them
// (what stands right at the field's edge), sky / clouds in place of the lake's.
const OWN = {
  // Forest Village: a rail fence along the field, flowers at its foot
  trees: {
    edge(A) {
      const { fld, FW, FS } = A; const w = pal('#d8ac74', '#b98a5a', '#7a5234');
      for (let x = 0; x < FW; x += 1) { fld.set(x, FS - 9, w[0]); fld.set(x, FS - 8, w[2]); fld.set(x, FS - 5, w[1]); fld.set(x, FS - 4, w[2]); }
      for (let x = 5; x < FW; x += 16) for (let k = 1; k <= 11; k += 1) { fld.set(x, FS - k, k === 11 ? w[0] : w[1]); fld.set(x + 1, FS - k, k === 11 ? w[0] : w[2]); }
      const fl = pal('#ff8fa3', '#ffd43b', '#ffffff', '#b197fc'); const r = rng(4);
      for (let x = 2 + Math.floor(r() * 6); x < FW - 2; x += 4 + Math.floor(r() * 9)) { const c = fl[Math.floor(r() * fl.length)]; const y = FS - 1 - Math.floor(r() * 3); fld.set(x, y, c); fld.set(x, y + 1, C('#2c7a34')); if (r() < 0.4) fld.set(x + 1, y, c); }
    },
  },
  // Royal Castle: banners on the wall, a torch by the door
  castle: {
    edge(A) {
      const { fld, FW, FS, r } = A; const sets = [['#e64980', '#c2255c'], ['#7048e8', '#5f3dc4'], ['#1c7ed6', '#1864ab']];
      for (let x = 30 + Math.floor(r() * 20), i = 0; x < FW - 12; x += 52 + Math.floor(r() * 30), i += 1) {
        // (only on the open wall: a tower's roof stands higher than the battlements)
        let clear = true; for (let dx = -3; dx < 11; dx += 1) if (fld.on(x + dx, FS - 27)) clear = false;
        if (clear) fld.stamp(BANNER(...sets[i % sets.length]), x, FS - 18);
      }
      A.along(0.78, (x) => { fld.rect(x + 19, FS - 12, 2, 5, C('#6a4a2a')); A.live.torch = [x + 19, FS - 13]; });
      // where the wall meets the yard: a line of shade, weeds in the joint
      for (let x = 0; x < FW; x += 1) { fld.tint(x, FS - 1, INK, 0.35); if (h2(x, 3, 12) < 0.12) { fld.set(x, FS - 1, C('#4c8a3a')); if (h2(x, 4, 12) < 0.5) fld.set(x, FS - 2, C('#6cb04a')); } }
    },
  },
  // Sunset Beach: the sun going down into the sea, palms along the top of the beach
  palms: {
    back(A) {
      const { sky, FS, VW } = A; const hz = FS - (A.water || 15); // the horizon's row
      const band = pal('#b8607a', '#e0785e', '#f0a060', '#5cc4d0', '#3bc9db', '#7fdce4');
      for (let sx = Math.round(VW * 0.68); sx < sky.w + 80; sx += Math.round(VW * 1.3)) {
        glow(sky, sx, hz - 2, 44, C('#ffc060'), 0.42, 0.62); glow(sky, sx, hz - 2, 28, C('#ffe090'), 0.7, 0.8);
        for (let y = hz - 22; y < hz; y += 1) for (let x = sx - 20; x <= sx + 20; x += 1) {
          if (Math.hypot(x - sx, y - (hz - 2)) > 20) continue;
          const k = hz - y; if (k === 6 || k === 7 || k === 12) continue; // thin clouds lie across it
          sky.set(x, y, k > 15 ? C('#fff8d8') : k > 8 ? C('#ffec9a') : C('#ffd066'));
        }
      }
      // islands a long way off, then the sea: the sun's path on it, lines of light where the swell runs
      ridge(sky, hz, (x) => Math.max(0, 20 * vnoise(x, 0, 80, 7) - 12), (x, y, k) => (k === 0 ? C('#b06a9c') : C('#8a4a8c')));
      for (let y = hz; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) {
        const k = y - hz; let c = band[Math.min(band.length - 1, Math.floor(k / 2.6) + (bayer(x, y) < (k / 2.6) % 1 ? 1 : 0))];
        const sx = Math.round(VW * 0.68) + Math.round((x - VW * 0.68) / (VW * 1.3)) * Math.round(VW * 1.3);
        if (Math.abs(x - sx) < 10 + k * 2.4 && h2(x >> 1, y, 3) < 0.62 - k * 0.02) c = h2(x >> 1, y, 4) < 0.5 ? C('#fff4c0') : C('#ffd880');
        else if (k > 2 && h2(x >> 2, y, 6) < 0.09) c = lit(c, 0.3);
        sky.set(x, y, c);
      }
    },
    far(A) {
      const { fld, FW, FS, r } = A; const P = { leaf: fade(PALM, '#ff9a4a', 0.12), trunk: pal('#b8865a', '#7a5438') };
      // dry sand along the top of the beach, the foam's edge on it
      for (let x = 0; x < FW; x += 1) { const h = 4 + Math.round(1.4 * vnoise(x, 0, 24, 3)); for (let k = 0; k < h; k += 1) fld.set(x, FS - 1 - k, k === h - 1 ? (h2(x >> 1, 1, 5) < 0.7 ? WHITE : C('#ffe9b8')) : k === h - 2 ? C('#e0b070') : h2(x, k, 2) < 0.15 ? C('#e8c080') : C('#f8d49a')); }
      A.live.surf = FS - 5;
      A.along(0.2, (x) => fld.stamp(HUT, x, FS - 13));
      A.along(0.47, (x) => { fld.stamp(PARASOL, x, FS - 12); fld.stamp(SANDCASTLE, x + 26, FS - 9); });
      for (let x = 18 + Math.floor(r() * 30); x < FW; x += 50 + Math.floor(r() * 80)) {
        const n = 1 + Math.floor(r() * 2.4);
        for (let i = 0; i < n; i += 1) { const h = 38 + Math.floor(r() * 16); const lean = (r() - 0.5) * 0.6; fld.stamp(palmTree(36, h, seedOf(r), P, lean), Math.round(x + i * 15 - (lean >= 0 ? 36 * 0.29 : 36 * 0.71)), FS - h); }
      }
      for (let x = 6 + Math.floor(r() * 12); x < FW; x += 16 + Math.floor(r() * 40)) for (let i = -1; i <= 1; i += 1) for (let k = 0; k < 3 - Math.abs(i); k += 1) fld.set(x + i * 2, FS - 2 - k, PALM[2 + Math.abs(i)]);
      A.along(0.84, (x) => fld.stamp(STARFISH, x, FS - 3));
    },
  },
  // Under the Sea: deep water all round, light slanting down, a wreck far off, a reef close by
  sea: {
    sky: ['#9fe0ff', '#58b4f4', '#2f8ade', '#1f6cc0', '#1858a4'],
    clouds: null,
    back(A) {
      const { sky, FS, VW } = A;
      // the surface from below: a bright skin that ripples
      for (let x = 0; x < sky.w; x += 1) { const d = 2 + Math.round(1.6 * Math.sin(x * 0.11 + 3 * vnoise(x, 0, 40, 3)) + vnoise(x, 0, 7, 4)); for (let y = 0; y < d; y += 1) sky.set(x, y, y === d - 1 ? C('#e8f8ff') : C('#c0ecff')); }
      // beams of light, wider and fainter as they sink
      for (let y = 3; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) {
        const v = vnoise(x - y * 0.55, 0, 26, 7) * 0.7 + vnoise(x - y * 0.55, 0, 9, 8) * 0.3;
        if (v > 0.56 && bayer(x, y) < (v - 0.56) * 5 * (1 - y / (FS * 1.15))) sky.set(x, y, mixc(sky.get(x, y), '#c8f0ff', 0.34));
      }
      // far reefs, dim in the blue, and a ship that went down long ago
      ridge(sky, FS, (x) => 5 + 13 * vnoise(x, 0, 60, 11) + 3 * vnoise(x, 0, 9, 12), (x, y, k) => (k === 0 ? C('#2a72b8') : C('#1f5a9c')));
      for (let x = Math.round(VW * 0.24); x < sky.w; x += Math.round(VW * 1.35)) sky.stamp(WRECK, x, FS - 17);
      ridge(sky, FS, (x) => 2 + 9 * vnoise(x, 0, 34, 13) ** 1.5, (x, y, k) => (k === 0 ? C('#2c86a8') : h2(x, y, 3) < 0.2 ? C('#1c6488') : C('#22749a')));
      A.drifters = [
        { pic: WHALE.canvas(), x: Math.round(VW * 0.9), y: Math.round(FS * 0.2), v: 2.2 },
        { pic: school(['#ffd43b', '#fff3bf'], 7, 5).canvas(), x: Math.round(VW * 0.3), y: Math.round(FS * 0.36), v: 7 },
        { pic: school(['#ff8787', '#ffc9c9'], 5, 9).canvas(), x: Math.round(VW * 1.1), y: Math.round(FS * 0.52), v: 5 },
      ];
      A.live.bubbles = true;
    },
    far(A) {
      const { fld, FW, FS, r } = A; const kelp = pal('#63d2a0', '#2f9e6a', '#1c7a5a', '#145a4a');
      // kelp swaying up from the floor, coral and rock between
      for (let x = 4 + Math.floor(r() * 14); x < FW; x += 9 + Math.floor(r() * 30)) {
        const h = 16 + Math.floor(r() * Math.min(34, FS - 22)); const ph = r() * 6; const far = r() < 0.4;
        for (let k = 0; k < h; k += 1) {
          const sx = x + Math.round(Math.sin(k * 0.22 + ph) * 2.2 * (k / h + 0.3)); const c = far ? kelp[3] : k % 6 < 3 ? kelp[1] : kelp[2];
          fld.set(sx, FS - 1 - k, c); fld.set(sx + 1, FS - 1 - k, far ? kelp[3] : kelp[2]);
          if (k % 5 === 2 && k > 3) { const d = (k / 5) % 2 < 1 ? -1 : 1; fld.set(sx + d * 2 + (d < 0 ? 0 : 1), FS - 1 - k, far ? kelp[2] : kelp[0]); fld.set(sx + d * 3 + (d < 0 ? 0 : 1), FS - 2 - k, far ? kelp[2] : kelp[0]); }
        }
      }
      const rock = pal('#7a9ab8', '#4a6c94', '#2c4a74');
      for (let x = 20 + Math.floor(r() * 30); x < FW; x += 44 + Math.floor(r() * 60)) { const rx = 5 + r() * 7; stoneAt(fld, x, FS - 2, rx, rx * 0.65, rock, x); }
      for (let x = 10 + Math.floor(r() * 20); x < FW - 6; x += 20 + Math.floor(r() * 36)) coralAt(fld, x, FS - 1, r);
      // sand heaped along the foot of it all
      for (let x = 0; x < FW; x += 1) { const h = 1 + Math.round(1.6 * vnoise(x, 0, 12, 9)); for (let k = 0; k < h; k += 1) fld.set(x, FS - 1 - k, k === h - 1 ? C('#a8e0d0') : C('#7cc4b4')); }
    },
  },
  // Moon Base: a rover parked by the field, a dish listening
  moon: {
    edge(A) {
      const { fld, FS } = A;
      A.along(0.16, (x) => { fld.stamp(DISH, x, FS - 15); A.live.blink = [x + 11, FS - 13]; });
      A.along(0.62, (x) => { fld.stamp(ROVER, x, FS - 9); for (let i = 0; i < 14; i += 1) fld.tint(x + i, FS - 1, INK, 0.3); });
    },
  },
  // Volcano Island: palms that the fire's light falls on
  volcano: {
    edge(A) {
      const { fld, FS } = A; const P = { leaf: fade(PALM, '#5a1c10', 0.42), trunk: pal('#6a4a3a', '#3a2620') };
      for (const [at, h, lean] of [[0.1, 40, 0.3], [0.52, 34, -0.25], [0.9, 44, 0.2]]) A.along(at, (x, rr) => fld.stamp(palmTree(34, h, seedOf(rr), P, lean), x, FS - h));
    },
  },
  jungle: {},
  // the Alaskan Fjord: the still water under the mountains, spruce in the snow along the field
  fjord: {
    back(A) {
      LOOKS.fjord.back(A);
      const { sky, FS } = A; const top = FS - (A.water || 11); const water = A.snowy ? pal('#1c2c5c', '#2a3f7a', '#4a5c98') : pal('#2f7f96', '#3d93a8', '#5fb0c0');
      for (let y = top; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) {
        const k = y - top;
        if (k === 0) { sky.set(x, y, A.snowy ? C('#c8d0f0') : C('#f4f9fc')); continue; } // snow along the far shore
        // the mountains lie on the water upside down, broken by ripples
        const up = sky.get(x + Math.round(Math.sin(k * 1.3 + x * 0.06) * (k / 4)), top - 1 - k * 2);
        let c = mixc(up, water[Math.min(2, Math.floor(k / 4))], 0.62);
        if (k % 3 === 2 && h2(x >> 2, k, 5) < 0.42) c = lit(c, 0.28);
        sky.set(x, y, c);
      }
    },
    far(A) {
      const { fld, FW, FS, r } = A; const P = { leaf: SPRUCE, trunk: pal('#5a4634', '#3a2c22') }; const Pb = { leaf: fade(SPRUCE, '#1c2c44', 0.3), trunk: P.trunk };
      // spruce in stands, the fjord showing between them
      for (let x = -8 + Math.floor(r() * 20); x < FW + 6;) {
        const n = 3 + Math.floor(r() * 6); const x0 = x;
        for (let i = 0; i < n; i += 1) { const w = 10 + Math.floor(r() * 5); const h = 20 + Math.floor(r() * 16); fld.stamp(pineTree(w, h, seedOf(r), Pb, { snow: true }), x, FS - 6 - h + Math.floor(r() * 3)); x += 5 + Math.floor(r() * 5); }
        for (let fx = x0 + 2; fx < x - 4;) { const w = 9 + Math.floor(r() * 5); const h = 14 + Math.floor(r() * 12); fld.stamp(pineTree(w, h, seedOf(r), P, { snow: true }), fx, FS - 2 - h); fx += 7 + Math.floor(r() * 12); }
        x += 30 + Math.floor(r() * 56);
      }
      A.along(0.52, (x) => fld.stamp(BOATHOUSE(true), x, FS - 15));
      A.along(0.2, (x) => fld.stamp(RACK, x, FS - 16));
      // snow lying deep along the field's edge
      const sn = pal('#ffffff', '#eef4f8', '#c9d8e4');
      for (let x = 0; x < FW; x += 1) { const h = 3 + Math.round(2.4 * vnoise(x, 0, 18, 71) + 1.2 * vnoise(x, 0, 5, 72)); for (let k = 0; k < h; k += 1) fld.set(x, FS - 1 - k, k === h - 1 ? sn[0] : k === 0 && bayer(x, k) < 0.5 ? sn[2] : sn[1]); }
    },
  },
  // the Wild West: a signpost, somebody's skull
  canyon: {
    edge(A) {
      const { fld, FS } = A;
      A.along(0.14, (x) => fld.stamp(SIGN, x, FS - 12));
      A.along(0.88, (x) => fld.stamp(SKULL, x, FS - 5));
    },
  },
  // the Florida Keys: conch houses in ice cream colors, palms and a white picket fence, the old
  // bridge and the sea between them
  keys: {
    far(A) {
      const { fld, FW, FS, r } = A; const P = { leaf: pal('#d6f090', '#a0d468', '#54aa5e', '#2c7a4a', '#1f5c44'), trunk: pal('#d8b08c', '#8a5a4c') };
      const grass = pal('#ccec98', '#74c268', '#3a9058'); const sand = pal('#fffdf4', '#ecdcc2');
      const hs = [['#ffc4d0', '#f49ab0'], ['#fff0a8', '#f0d078'], ['#b4ecdc', '#84ccc0'], ['#d4ccfa', '#aca4e0'], ['#ffd0a8', '#f0a880']]; let n = Math.floor(r() * 5);
      const tree = (x) => { const h = 34 + Math.floor(r() * 14); const lean = (r() - 0.5) * 0.55; fld.stamp(palmTree(34, h, seedOf(r), P, lean), Math.round(x - (lean >= 0 ? 34 * 0.29 : 34 * 0.71)), FS - 2 - h); };
      for (let x = 4 + Math.floor(r() * 12); x < FW;) {
        const k = 1 + Math.floor(r() * 2.5);
        for (let i = 0; i < k && x < FW + 10; i += 1) { if (r() < 0.6) tree(x - 2); fld.stamp(CONCHHOUSE(...hs[n % 5]), x, FS - 23); n += 1 + Math.floor(r() * 2); x += 31 + Math.floor(r() * 7); }
        tree(x + 4 + Math.floor(r() * 5)); if (r() < 0.6) tree(x + 16 + Math.floor(r() * 8));
        x += 40 + Math.floor(r() * 46); // the sea shows here
      }
      // the shore: a rim of sand, then grass
      for (let x = 0; x < FW; x += 1) { const h = 4 + Math.round(1.4 * vnoise(x, 0, 24, 3)); for (let j = 0; j < h; j += 1) fld.set(x, FS - 1 - j, j === h - 1 ? sand[0] : j === h - 2 ? sand[1] : h2(x, j, 2) < 0.2 ? grass[0] : j ? grass[1] : grass[2]); }
    },
    edge(A) {
      const { fld, FW, FS } = A; const w = pal('#ffffff', '#e4eaf6', '#a8aed0'); const r = rng(6);
      // hibiscus bushes, then the pickets in front of them, a gap here and there
      const lf = pal('#a0d468', '#459850', '#1f5c44'); const fl = pal('#ff5a7e', '#ffc84a', '#fff4f0', '#ff8a5a');
      for (let x = 6; x < FW; x += 22 + Math.floor(r() * 40)) { const R = 4 + Math.floor(r() * 4); for (let j = 0; j <= R; j += 1) { const hw = Math.round(R * 1.4 * Math.sqrt(1 - (j / (R + 0.5)) ** 2)); for (let i = -hw; i <= hw; i += 1) fld.set(x + i, FS - 2 - j, Math.abs(i) === hw || j === R ? lf[2] : h2(x + i, j, 7) < 0.12 ? fl[(x + j) % 4] : i + (R - j) < 0 ? lf[0] : lf[1]); } }
      for (let x = 0; x < FW; x += 1) {
        const m = x % 92; if (m > 80) continue; // the gate
        fld.set(x, FS - 6, w[1]); fld.set(x, FS - 5, w[2]); fld.set(x, FS - 3, w[2]);
        if (x % 4 < 2) for (let j = 1; j <= 8; j += 1) if (j < 8 || x % 4 === 0) fld.set(x, FS - j, x % 4 === 0 ? w[0] : w[1]);
        if (x % 4 === 2) for (let j = 1; j <= 7; j += 1) if (j !== 5 && j !== 6) fld.tint(x, FS - j, INK, 0.28);
      }
      A.along(0.3, (x) => fld.stamp(ROOSTER, x - (x % 92 > 70 ? 20 : 0), FS - 19));
      A.along(0.7, (x) => fld.stamp(KEYCAT, x - (x % 92 > 66 ? 26 : 0), FS - 15));
    },
  },
  rainbow: {},
  spires: {},
};

/** A school of little fish, all swimming one way. cols: [body, belly]. */
function school(cols, n, seed) {
  const r = rng(seed); const p = new Pic(44, 22); const f = FISH(...cols);
  for (let i = 0; i < n; i += 1) p.stamp(f, Math.floor(r() * 36), Math.floor(r() * 17));
  return p;
}

/**
 * Paints what stands behind a field. o: { W: the view's width, wide: the whole field's width
 * when the view moves over it (hockey, tag), h: the backdrop's height }, all in game pixels;
 * o.loop: the field goes on forever (tag: see drawFrontLoop). For a hill (js/hillart.js):
 * o.front false: only the sky is wanted; o.tall: a sky with room for a lake's big clouds;
 * o.snowy / o.autumn: the season's sky and far land; o.water: rows of sea or fjord at its foot.
 * Returns { sky, front, clouds, span, live, VW, FS, low }: sky is the sky and the far land (it
 * moves at PAR of the view's way), front what stands along the field's edge (clear where the
 * sky shows; as wide as the field); a cloud is drawn at ((x + t * v) mod span) - its width;
 * low is the sky's color at its foot.
 */
export function paintBack(map, o) {
  const it = backSteps(map, o);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/**
 * paintBack a step at a time (a generator: the same pictures, with a pause between the sky, the far
 * land and each cloud). The ski race paints its sky this way, a slice a frame (js/skiview.js).
 */
export function* backSteps(map, o) {
  const Z = FZ; const kind = KIND[map] || 'trees'; const look = LOOKS[kind]; const own = OWN[kind] || {};
  const VW = o.W * Z; const FW = (o.wide || o.W) * Z; const FS = o.h * Z;
  const SW = VW + Math.ceil((FW - VW) * PAR) + 2;
  const row = o.front !== false;
  const sky = new Pic(SW, FS); const fld = row ? new Pic(FW, FS) : null;
  const A = { Z, FW, FS, BX: 0, VW, SW, sky, fld, look, r: rng(o.seed || 207), snowy: Boolean(o.snowy), autumn: Boolean(o.autumn), water: o.water, dry: true, live: {} };
  // (when the row comes back mirrored, nothing stands across its end: it would be two of itself)
  const end = FW - (o.loop ? 70 : 20);
  A.along = (first, fn) => { const r = rng(Math.round(first * 1000) + 5); for (let x = VW * first; x < end; x += VW * (0.9 + r() * 0.5)) fn(Math.round(x), r); };
  const tones = own.sky || (A.snowy && look.wintersky) || look.sky;
  skyFill(sky, tones);
  yield 'sky';
  if (own.back) own.back(A); else look.back?.(A);
  yield 'back';
  // clouds: smaller than a lake's where the sky is a narrow one
  const clouds = []; const span = SW + 160;
  const cl = own.clouds === undefined ? (A.snowy && look.winterclouds) || look.clouds : own.clouds;
  if (cl) {
    const cr = rng(47); const band = pal(...cl.tones); const big = o.tall ? 1.5 : 1;
    const count = Math.max(3, Math.round((cl.n * span) / (o.tall ? 640 : 560)));
    for (let i = 0; i < count; i += 1) {
      const far = i % 3 === 2; const w = Math.round((far ? 18 + cr() * 14 : 28 + cr() * 30) * big * (cl.wide ?? 1)); const h = Math.max(4, Math.round(w * (far ? 0.26 : 0.34) * (cl.thick ?? 1)));
      const at = cr(); const y = Math.round(FS * (o.tall ? (far ? 0.36 + at * 0.2 : 0.05 + at * 0.3) : far ? 0.26 + at * 0.16 : 0.02 + at * 0.2));
      const tn = far ? fade(band, tones[Math.min(tones.length - 1, 3)], 0.35) : band;
      clouds.push({ pic: cloudPic(w, h, 300 + i * 7, tn, cl.flat ?? 0.5).canvas(), x: Math.round(((i + cr() * 0.7) / count) * span), y, v: (far ? 1 : 1.8 + cr() * 1.1) * (cl.speed ?? 1) });
      yield 'cloud';
    }
    clouds.sort((a, b) => a.v - b.v);
  }
  if (row) {
    const F = own.snowFar ? { ...A, snowy: true } : A;
    if (own.far) own.far(F); else look.far(F);
    own.edge?.(F);
    yield 'row';
  }
  for (const d of A.drifters || []) clouds.push(d);
  return { sky: sky.canvas(), front: row ? fld.canvas() : null, clouds, span, live: A.live, VW, FS, reach: (FW - VW) / Z, low: tones[tones.length - 1] };
}

/**
 * Where the sky's view is when the field goes on forever (tag): it follows the view at first
 * and ever more slowly after, and never goes past `reach` (game pixels), where the sky ends.
 */
export const easeCam = (cam, reach) => reach * (1 - Math.exp(-Math.max(0, cam) / reach));

/** Draws a field's sky: the far land, what moves in it, the clouds. cam: the view's left edge on the field, in game pixels. */
export function drawSky(ctx, b, t, cam = 0) {
  const far = Math.round(cam * FZ * PAR);
  ctx.drawImage(b.sky, -far, 0);
  skyLife(ctx, b.live, t, -far, b.VW, b.FS);
  for (const c of b.clouds) ctx.drawImage(c.pic, Math.round(((((c.x + t * c.v) % b.span) + b.span) % b.span) - c.pic.width - far), c.y);
  if (b.live.bubbles) for (let i = 0; i < 14; i += 1) { // bubbles climbing to the surface
    const ph = (t * (0.1 + (i % 4) * 0.025) + i * 0.173) % 1; const x = ((i * 97.3) % (b.VW + 20)) - 10 + Math.sin(t * 1.3 + i) * 3; const y = Math.round(b.FS - 6 - ph * (b.FS - 10));
    ctx.fillStyle = i % 3 ? 'rgba(232,248,255,0.85)' : '#ffffff'; ctx.fillRect(Math.round(x), y, i % 3 ? 1 : 2, i % 3 ? 1 : 2);
  }
}

/** What moves on the front row between its columns x0 and x1 (a torch, a waterfall, the foam's edge). */
function frontLife(ctx, b, t, x0, x1) {
  ctx.save(); ctx.translate(x0, 0);
  fieldLife(ctx, b.live, t, -x0, x1 - x0);
  ctx.restore();
  if (b.live.surf != null) { // the sea's edge runs up the sand and back
    const y = b.live.surf; ctx.fillStyle = '#ffffff';
    for (let x = x0 - (x0 % 6); x < x1; x += 6) { const up = Math.sin(t * 1.1 + x * 0.045) + 0.5 * Math.sin(t * 0.7 + x * 0.11); ctx.fillRect(x + Math.round(up * 2), y - Math.round(up * 1.3), 4, 1); }
  }
}

/** Draws what moves on the front row, over the painted field. */
export function drawFront(ctx, b, t, cam = 0) {
  const cx = Math.round(cam * FZ);
  ctx.save(); ctx.translate(-cx, 0);
  frontLife(ctx, b, t, cx, cx + b.VW);
  ctx.restore();
}

/**
 * Draws the front row of a field that goes on forever (tag). The row was painted some screens
 * wide; past its end it comes back mirrored, then forward again, so it never shows a seam.
 */
export function drawFrontLoop(ctx, b, t, cam = 0) {
  const P = b.front.width; const cx = Math.round(cam * FZ);
  for (let n = Math.floor(cx / P); n * P < cx + b.VW; n += 1) {
    const back = n & 1;
    // the row's columns that show
    const x0 = Math.max(0, back ? (n + 1) * P - cx - b.VW : cx - n * P); const x1 = Math.min(P, (back ? (n + 1) * P - cx : cx - n * P + b.VW));
    if (x1 <= x0) continue;
    ctx.save();
    if (back) { ctx.translate((n + 1) * P - cx, 0); ctx.scale(-1, 1); } else ctx.translate(n * P - cx, 0);
    ctx.drawImage(b.front, x0, 0, x1 - x0, b.FS, x0, 0, x1 - x0, b.FS);
    frontLife(ctx, b, t, x0, x1);
    ctx.restore();
  }
}

/** The map's ground for a field: w x h game pixels, a canvas in fine pixels. o: see groundPic. */
export const paintGround = (map, w, h, o) => groundPic(fieldLook(map), w * FZ, h * FZ, o).canvas();

/** The map's rink ice: w x h game pixels, a canvas in fine pixels. */
export const paintIce = (map, w, h) => icePic(fieldLook(map), w * FZ, h * FZ).canvas();

/** An oval line in fine pixels on a 2D context (a center circle, a face-off ring): wd pixels thick. */
export function oval(x, cx, cy, rx, ry, col, wd = 2) {
  x.fillStyle = col;
  for (let yy = -ry - wd; yy <= ry + wd; yy += 1) for (let xx = -rx - wd; xx <= rx + wd; xx += 1) {
    const d = Math.hypot(xx / rx, yy / ry); const edge = (d - 1) * Math.min(rx, ry);
    if (edge > -wd / 2 && edge <= wd / 2) x.fillRect(cx + xx, cy + yy, 1, 1);
  }
}

