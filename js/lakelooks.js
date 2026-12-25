// What each fishing lake looks like (js/lakeart.js paints with these): one look for each lake's
// far shore kind (SPOTS[map].far in js/fishing.js). A look has
//   sky, wintersky   the sky's colors from the top down to the water
//   clouds           { tones: [top, body, shade, under], n, ... } or none
//   back(A)          the far land, painted on the sky layer (A.sky)
//   far(A)           the far shore, painted on the lake's own layer (A.fld) above row A.FS
//   frame(A)         something tall on the near bank, at the picture's left edge
//   secret(A, x, y)  something buried in the bank, for a kid to find
//   props(A), bed(A) small things on top of the bank and on the lake bed
//   earth(A, L)      what the bank is made of: returns (x, y, depth) => color
//   turf             'grass' (the default), 'sand', 'rock' or 'icing'
// Sizes are in fine pixels (two for each game pixel).
import { vnoise, h2, bayer, clamp, rng } from './pixelkit.js';
import { PR } from './pirateart.js';
import { skullRock, pirateShip, shipHouse, jollyRoger } from './pirateshapes.js';
import { C, mixc, lit, pal, fade, dith, art, starField, orb, cloudPic, ridge, woodedHills, softHills, peaks, mesa, stoneAt, crownTree, pineTree, palmTree, bareTree, reeds, saguaro, lollipop, crystal, TAU } from './lakekit.js';

const GREENS = pal('#a4dc5a', '#6cc552', '#3c9a3c', '#2c7a34', '#1c5a30');
const BARK = pal('#8a5a34', '#5a3a22');
const FROST = pal('#ffffff', '#e4edf8', '#b4c4da', '#8898b4', '#5c6a8a'); // a leafy tree under snow
const SPRUCE = pal('#5a9a6a', '#3a7a56', '#28604a', '#1c4a3e', '#123630');
const JUNGLE = pal('#b0e45a', '#5cc24a', '#2f9e44', '#1f7a3c', '#145a34');
const PALM = pal('#c0e860', '#84cc4a', '#44a448', '#2a7c44', '#1c5c40');
const WHITE = [255, 255, 255];

const seedOf = (r) => 1 + Math.floor(r() * 9999);
const wrap = (n, m) => ((n % m) + m) % m;

/** The far bank: a low rise along the water, from the near bank to the lake's far end. */
export function strip(A, hgt, tone) {
  const { fld, BX, FW, FS } = A;
  for (let x = BX; x < FW; x += 1) { const h = Math.round(hgt(x)); for (let k = 0; k < h; k += 1) fld.set(x, FS - 1 - k, tone(x, k, h)); }
}

/** A big tree's trunk from row y0 down to the ground at y1: bark in strokes, wider at the foot. cols: [light, mid, dark]. */
export function trunk(p, cx, y0, y1, w0, w1, cols, seed) {
  for (let y = y0; y <= y1; y += 1) {
    const t = (y - y0) / Math.max(1, y1 - y0); const flare = Math.max(0, 1 - (y1 - y) / 8) ** 2 * w1 * 0.5;
    const half = (w0 + (w1 - w0) * t) / 2 + flare; const mid = cx + Math.sin(y * 0.05 + seed) * 1.2;
    for (let x = Math.round(mid - half); x <= Math.round(mid + half); x += 1) {
      const s = (x - mid) / half;
      let c = s < -0.45 ? cols[0] : s > 0.35 ? cols[2] : cols[1];
      if (h2(x + Math.round(Math.sin(y * 0.13) * 1.5), y >> 3, seed) < 0.22) c = s > 0.35 ? lit(cols[2], -0.15) : s < -0.45 ? cols[1] : cols[2];
      p.set(x, y, c);
    }
  }
}

/** A soft light round a point: dots of color, thinner further out. */
export function glow(p, cx, cy, rad, col, k = 0.7, squash = 1) {
  for (let y = Math.max(0, Math.floor(cy - rad * squash)); y <= Math.min(p.h - 1, cy + rad * squash); y += 1) for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(p.w - 1, cx + rad); x += 1) {
    const d = Math.hypot(x - cx, (y - cy) / squash) / rad; if (d >= 1) continue;
    if (bayer(x, y) < k * (1 - d) ** 1.4) p.set(x, y, col);
  }
}

/** A hollow in the earth: a dark room with a lighter floor. */
function hollow(p, cx, cy, rx, ry, dark, floor) {
  for (let dy = -ry; dy <= ry; dy += 1) for (let dx = -rx; dx <= rx; dx += 1) if ((dx / rx) ** 2 + (dy / ry) ** 2 <= 1) p.set(cx + dx, cy + dy, dy > ry * 0.62 ? floor : dark);
}

/** A round tower: stone lit from the left, courses of blocks, a pointed roof or battlements. st: [light, mid, dark, line]. */
export function tower(p, x, base, w, h, st, roof, o = {}) {
  for (let k = 0; k < h; k += 1) for (let i = 0; i < w; i += 1) {
    const s = i / (w - 1); const stag = (Math.floor(k / 6) % 2) * 3;
    let c = s < 0.28 ? st[0] : s > 0.72 ? st[2] : st[1];
    if (k % 6 === 5) c = mixc(c, st[3], 0.45); else if ((i + stag) % 6 === 0 && h2(i, k >> 1, w) < 0.6) c = mixc(c, st[3], 0.3);
    p.set(x + i, base - 1 - k, c);
  }
  const mid = x + Math.floor(w / 2);
  if (roof) {
    const rh = o.roofH ?? Math.round(w * 0.95);
    for (let k = 0; k < rh; k += 1) { const half = ((w / 2 + 1.5) * (rh - k)) / rh; for (let i = Math.round(-half); i < Math.round(half); i += 1) p.set(mid + i, base - h - 1 - k, i < -half * 0.3 ? roof[0] : i > half * 0.35 ? roof[2] : roof[1]); }
    if (o.flag) { for (let k = 0; k < 8; k += 1) p.set(mid, base - h - rh - 1 - k, st[3]); p.rect(mid + 1, base - h - rh - 8, 5, 3, C(o.flag)); p.rect(mid + 1, base - h - rh - 8, 3, 1, lit(C(o.flag), 0.35)); }
  } else for (let i = 0; i < w; i += 1) if (i % 4 < 2) { p.set(x + i, base - h - 1, st[0]); p.set(x + i, base - h - 2, st[0]); }
  for (const [wx, wy, on] of o.windows || []) { p.rect(x + wx, base - wy, 2, 3, on ? C('#ffe066') : st[3]); if (on) p.set(x + wx, base - wy, C('#fff9db')); }
}

// ---------- little pictures drawn by hand ----------
const CABIN = (snow) => art([
  '...........kk....',
  '...........kk....',
  '....rrrrrrrkkr...',
  '...rRRRRRRRRRRr..',
  '..rRRRRRRRRRRRRr.',
  '.rRRRRRRRRRRRRRRr',
  '..WwwwwwwwwwwwwW.',
  '..WwyywwwwwddwwW.',
  '..WwyywwwwwddwwW.',
  '..WwwwwwwwwddwwW.',
], { k: '#8a8f98', r: snow ? '#d3deee' : '#a8322a', R: snow ? '#ffffff' : '#e0483a', w: '#b98a5a', W: '#8f6540', y: '#ffe066', d: '#5a3a22' });
const MOLE = art([
  '....mmmmmm.....',
  '..mmmmmmmmmm...',
  '.mmmmmmmmeemmn.',
  'mmmMMMMmmmmmmpn',
  'mmMMMMMMmmmmmp.',
  '.mmMMMMmmmmmp..',
  '..ppmmmmmpp....',
], { m: '#5a4a48', M: '#78645e', n: '#f4a0b0', p: '#e89aa8', e: '#2a2028' });
const GHOST = art([
  '..wwwww..',
  '.wwwwwws.',
  'wwwwwwwss',
  'wwkwwkwss',
  'wwkwwkwss',
  'wwwwwwwss',
  'wwwoowwss',
  'wwwwwwwss',
  'wwwwwwwss',
  'w.ww.ww.s',
], { w: '#f4f7fc', s: '#c4d0e6', k: '#2a2a40', o: '#5a5a78' });
const CHEST = art([
  '..gG.g..Gg...',
  '.gGgGGgGgGg..',
  'kkkkkkkkkkkkk',
  'kBBBBkgkBBBBk',
  'kBbbbkGkbbbBk',
  'kkkkkkkkkkkkk',
  'kBbbbbbbbbbBk',
  'kBbbbbbbbbbBk',
  'kkkkkkkkkkkkk',
], { k: '#3a2a1a', B: '#a8743e', b: '#7e5228', g: '#fcc419', G: '#fff3bf' });
export const HUT = art([
  '.....tttttt......',
  '...tttttttttt....',
  '..tTTTTTTTTTTt...',
  '.tTTTTTTTTTTTTt..',
  '..wwwwwwwwwwww...',
  '..wwkkwwwwyyww...',
  '..wwkkwwwwyyww...',
  '..wwkkwwwwwwww...',
  '.pppppppppppppp..',
  '..p....p....p....',
  '..p....p....p....',
  '..p....p....p....',
], { t: '#a8742e', T: '#dcae52', w: '#c9a27a', k: '#4a3020', y: '#ffe066', p: '#6e5034' });
export const SANDCASTLE = art([
  '.....f.....',
  '.....pf....',
  '.....p.....',
  '..s.sss.s..',
  '..sssSsss..',
  '.sssSSSsss.',
  '.ssSSkSSss.',
  'sssSSkSSsss',
], { s: '#f8dca0', S: '#e0b870', k: '#a8803e', p: '#8a6a4a', f: '#e03131' });
export const STARFISH = art(['..o..', 'ooOoo', '.oOo.', '.o.o.'], { o: '#ff8a4a', O: '#ffc078' });
export const SHELL = art(['.ww.', 'wWWw', 'wWWw'], { w: '#fff4e6', W: '#f4c8b8' });
export const CRAB = art(['r.....r', '.rkrkr.', 'rrrrrrr', '.r.r.r.'], { r: '#e8503a', k: '#1b1430' });
export const SAILBOAT = art([
  '.....w.....',
  '....ww.....',
  '...www.s...',
  '..wwww.ss..',
  '.wwwww.sss.',
  '.wwwww.ssss',
  '......m....',
  'hhhhhhhhhhh',
  '.hHHHHHHHh.',
], { w: '#ffffff', s: '#e3ecf8', m: '#6a4a32', h: '#8a5a3a', H: '#b07a4e' });
export const GULL = art(['..ww..', '.wwwwy', 'gwwww.', '.gww..', '..o...'], { w: '#ffffff', g: '#b8c4d4', y: '#ffb020', o: '#ff922b' });
const ANCHOR = art([
  '....aaa....',
  '...a...a...',
  '....aaa....',
  '.....a.....',
  '..aaaaaaa..',
  '.....a.....',
  '.....a.....',
  'a....a....a',
  'aa...a...aa',
  '.aa..a..aa.',
  '..aaaaaaa..',
  '....aaa....',
], { a: '#4e5664' });
const ROCKET = art([
  '...r...',
  '..rrr..',
  '..www..',
  '.wwbww.',
  '.wwbww.',
  '.wwwww.',
  '.wwwww.',
  '.wrrrw.',
  '.wwwww.',
  'rwwwwwr',
  'rr...rr',
], { r: '#e8503a', w: '#e9ecf4', b: '#4dabf7' });
// The Florida Keys: a queen conch, a pelican, a conch house (walls and shade), a rooster, a cat, the buoy
export const CONCH = art(['....o..', '..oOoo.', 'oOWWPPo', '.oPPpr.', '...rr..'], { o: '#c89078', O: '#f4d8bc', W: '#fff4e6', P: '#ffb0b8', p: '#f07e90', r: '#a84a64' });
export const CONCHHOUSE = (a, b) => art([
  '..............kk..........',
  '............tTTTtt........',
  '..........tTTTTtttss......',
  '........tTTTTtTTtttsss....',
  '......tTTTTTtTTTTttttsss..',
  '....tTTTTTtTTTTTTTttttttss',
  '..tTTTTTTTTTTTTTTTTTttttss',
  '..eeeeeeeeeeeeeeeeeeeeeeee',
  '..Aaaaaaaaaaaaaaaaaaaaaabb',
  '..AagyGgaaagyGgaaagyGgaabb',
  '..AagyyyaaagyyyaaagyyyaaBb',
  '..AagyyyaaagyyyaaagyyyaaBb',
  '.wwwwwwwwwwwwwwwwwwwwwwwww',
  '.eeeeeeeeeeeeeeeeeeeeeeeee',
  '..wdbdddddwddddddwddbddwd.',
  '..wbagyybdwbddddbwdagyybwd',
  '..wbagyybdwbdDDdbwdagyybwd',
  '..wbagyybdwbdDDdbwdagyybwd',
  '..wbaaaabdwbdDDdbwdaaaabwd',
  '..wwwwwwwwwbdDDdbwwwwwwwwd',
  '..w.w.w.w.wbdDDdbw.w.w.w.d',
  '.ssssssssssssssssssssssss.',
], { k: '#b06052', t: '#a2b6c6', T: '#e6f0f2', s: '#7c90a8', e: '#8a8ab0', A: '#fffaf4', a, b, B: b, g: '#3aa09a', y: '#4a6a9a', G: '#a8dcf4', w: '#ffffff', d: '#9088b0', D: '#c84a5a' });
export const ROOSTER = art([
  '..G.......rr..',
  '.GgG......orr.',
  '.GgG.....OOkoy',
  'Gg.gG....OOrr.',
  'gg.gG...OOOr..',
  '...gbbbbOOO...',
  '...gbbobbOb...',
  '....bboobb....',
  '.....bbbb.....',
  '......y.y.....',
  '......y.y.....',
], { r: '#e0483a', o: '#e88a3a', O: '#f8b45a', b: '#a8502c', g: '#2e6a5a', G: '#4a9a7a', y: '#ffc84a', k: '#2c2140' });
export const KEYCAT = art([
  '.........o..o.',
  '.........oooo.',
  'd........okok.',
  'od....dooowpw.',
  '.oooooooooww..',
  '..oodoodoooo..',
  '..oo.....o.w..',
], { o: '#e89a4c', d: '#b8683a', w: '#fff4e0', p: '#ff9aa8', k: '#2c2140' });
const PELICAN = art([
  '.......wwww.......',
  '......wwwkww......',
  '......wwwwwyy.....',
  '.......wwwooooo...',
  '.......WwwOoooooo.',
  '......wwww.OOoooo.',
  '......www....OO...',
  '.....wwww.........',
  '...bbwwwww........',
  '..bBBbwwwww.......',
  '.bBBBBbwwww.......',
  '.bBbBBBbwww.......',
  'dBBBbBBbwwW.......',
  'ddBBBbbbWW........',
  '.ddBBBbWW.........',
  '..ddddWW..........',
  '...d.g.g..........',
  '.....gg.gg........',
], { w: '#fffaf0', W: '#d8ccc4', b: '#a89088', B: '#7a6468', d: '#4a3844', y: '#ffd25a', o: '#f0a03c', O: '#c8702c', k: '#2c2140', g: '#6a7a88' });
const BUOY = art([
  '....rRr....',
  '..rRRrrdd..',
  '.kkkkkkkkk.',
  '.kKKkkkkkk.',
  'yYYYyyyyyoo',
  'yYYyyyyyyoo',
  'kKKkkkkkkkk',
  'rRRrrrrrrdd',
  'rRRrrrrrrdd',
  'rRRrrrrrrdd',
  '.rrrrrrrdd.',
  '.kkkkkkkkk.',
], { r: '#d8443c', R: '#ff8a70', d: '#96283c', k: '#2c2440', K: '#5a5478', y: '#ffce3a', Y: '#fff0a0', o: '#e09a2c' });
const SLEEPCAT = art([
  '..o...o.........',
  '..oo.oo..dooo...',
  '..ooooo.oodooo..',
  '..okokoooodoood.',
  '..owpwooooodoood',
  '..wwwwooooooooo.',
  '.wpwpwpooooooood',
  '.wwwwwwwoooooooo',
  '..dddddddddddoo.',
], { o: '#e89a4c', d: '#b8683a', w: '#fff4e0', p: '#ffb0b8', k: '#5a3028' });
const FISHBONE = art(['w.w.w.www', 'wwwwwwwkw', 'w.w.w.www'], { w: '#f8f0e0', k: '#5a4a5a' });
export const DISH = art([
  '......dd.......',
  '....ddDDd......',
  '..ddDDDDDd.r...',
  '.dDDDDDDDd.....',
  '..dDDDDDd......',
  '...ddddd.......',
  '.....pp........',
  '.....pp........',
  '....pppp.......',
  '..bbbbbbbb.....',
  '..bBBBBBBb.....',
  '..bBgBBrBb.....',
  '..bbbbbbbb.....',
], { d: '#8088c0', D: '#dfe4f8', r: '#ff5a5a', p: '#6a7098', b: '#565c98', B: '#9aa0cc', g: '#69db7c' });
const MOONMOUSE = art([
  '....ccccc....',
  '...c.p.p.c...',
  '..c.pmmmp.c..',
  '..c.mkmkm.c..',
  '..c.mmnmm.c..',
  '...cmmmmmc...',
  '...mmmmmmm...',
  '..mmmwwwmmyy.',
  '..mmmwwwmmyY.',
  't..mm...mm...',
  '.tt..........',
], { c: '#a8e0ff', p: '#f4a0b0', m: '#c4c4d4', k: '#1b1430', n: '#f783ac', w: '#ffffff', y: '#ffd43b', Y: '#e09a10', t: '#f4a0b0' });
const EGG = art([
  '...ppp...',
  '..pPPpp..',
  '.pPPpppp.',
  '.pPpgppp.',
  'pPppppgpd',
  'pppgppppd',
  'ppppppppd',
  '.ppgpppd.',
  '.pppppdd.',
  '..pdddd..',
], { p: '#9c36b5', P: '#da77f2', g: '#ffd43b', d: '#5f1e7a' });
const TOUCAN = art([
  '...kkk.....',
  '..kkwkooo..',
  '..kkkkoooy.',
  '..kkkk.oo..',
  '.kkkkk.....',
  '.kwwkk.....',
  '.kwwkk.....',
  '..kkk......',
  '..y.y......',
], { k: '#1b1430', w: '#ffffff', o: '#ff922b', y: '#ffd43b' });
const IDOL = art([
  '..ggggg..',
  '.gGGGGGg.',
  '.gGrGrGg.',
  '.gGGGGGg.',
  '.gGgggGg.',
  '..gGGGg..',
  '.ggGGGgg.',
  'gGGGGGGGg',
  'gGgGGGgGg',
  '.gGGGGGg.',
  '.gGg.gGg.',
  '.ggg.ggg.',
], { g: '#d89400', G: '#ffd43b', r: '#e03131' });
export const BOATHOUSE = (snow) => art([
  '.........kkk.........',
  '.......kkkkkkk.......',
  '.....kkkkkkkkkkk.....',
  '...kkkkkkkkkkkkkkk...',
  '.kkkkkkkkkkkkkkkkkkk.',
  '..RRRRRRRRRRRRRRRrr..',
  '..RRRwwwRRRRRwwwRrr..',
  '..RRRwywRRRRRwywRrr..',
  '..RRRwwwRRRRRwwwRrr..',
  '..RRRRRRRdddRRRRRrr..',
  '..RRRRRRRdddRRRRRrr..',
  '..ppppppppppppppppp..',
  '..p....p.....p....p..',
  '..p....p.....p....p..',
], { k: snow ? '#ffffff' : '#3a4250', R: '#c23a34', r: '#8e2828', w: '#ffffff', y: '#ffd870', d: '#4a2a22', p: '#6a5a4a' });
export const RACK = art([
  'p.................p',
  'ppppppppppppppppppp',
  'p..s...s...s...s..p',
  'p..s...s...s...s..p',
  'p.sSs.sSs.sSs.sSs.p',
  'p.sSs.sSs.sSs.sSs.p',
  'p.sSs.sSs.sSs.sSs.p',
  'p..s...s...s...s..p',
  'p.s.s.s.s.s.s.s.s.p',
  'p.................p',
  'p.................p',
  'p.................p',
  'p.................p',
  'p.................p',
], { p: '#7a5e44', s: '#a8b4c4', S: '#e0e8f0' });
const HELMET = art([
  'h.........h',
  'hh.......hh',
  '.hh.sss.hh.',
  '..hsssssh..',
  '..sSSsssss.',
  '.sSSsssssss',
  '.sssgsgsgss',
  '.ss.ssss.ss',
], { h: '#f1e8d0', s: '#8a94a4', S: '#c8d0dc', g: '#fcc419' });
const WATERTOWER = art([
  '....rrrrr....',
  '...rrrrrrr...',
  '..rrrrrrrrr..',
  '.wwwwwwwwwww.',
  '.wWwWwWwWwWw.',
  '.wWwWwWwWwWw.',
  '.wWwWwWwWwWw.',
  '.wWwWwWwWwWw.',
  '.kkkkkkkkkkk.',
  '..p...p...p..',
  '..pp..p..pp..',
  '..p.p.p.p.p..',
  '..p..ppp..p..',
  '..p.p.p.p.p..',
  '..pp..p..pp..',
  '..p...p...p..',
], { r: '#8a4a2a', w: '#d0a070', W: '#a87a4a', k: '#5a3a22', p: '#6a4a32' });
const WINDMILL = art([
  '..b...b..',
  '...b.b...',
  '.bbbobbb.',
  '...b.b...',
  '..b.p.b..',
  '....p....',
  '...ppp...',
  '...p.p...',
  '..pp.pp..',
  '..p.p.p..',
  '..pp.pp..',
  '.pp...pp.',
  '.p.....p.',
], { b: '#c8ccd4', o: '#6a7078', p: '#6a4a32' });
export const SIGN = art([
  '.sssssssssss.',
  'sSSSSSSSSSSSs',
  'sSSffffSfSSSs',
  'sSfffffffSSSs',
  'sSSffffSfSSSs',
  'sSSSSSSSSSSSs',
  '.sssssssssss.',
  '.....pp......',
  '.....pp......',
  '.....pp......',
  '.....pp......',
  '.....pp......',
], { s: '#6a4a2e', S: '#c89a62', f: '#4a6a8a', p: '#7a5a3a' });
export const SKULL = art(['h.......h', '.hsssssh.', '..sksks..', '..sssss..', '...s.s...'], { h: '#e8dcc0', s: '#f4ecd8', k: '#3a2a22' });
const DINO = art([
  '.bbb...........................',
  'bbobb..........................',
  'bbbbbb.........................',
  'b.b.bbb........................',
  '....bbb..b.b.b.b.b.............',
  '.....bbbbbbbbbbbbbbbb..........',
  '......bbbbbbbbbbbbbbbbbb.......',
  '.....b.b.b.b.b.b...bbbbbbb.....',
  '.....b.b.b.b.b.b.b....bbbbbbb..',
  '......b.b.b.b.b..b.......bbbbbb',
  '.......b.b.b.....bb...........b',
  '.................b.b...........',
  '................bb..bb.........',
], { b: '#f0e4c8', o: '#5a3a2a' });
// Zion's: a goblin rock with its eyes open, one still shut, the number 4 condor having a look at
// you, and a rock squirrel asleep on everybody's snacks
const GOBLIN = (awake) => art([
  '...cccccc...',
  '..ccccccpp..',
  '.lppppppppd.',
  'lpppppppppdd',
  'lprrrrrrrrdd',
  awake ? 'lpwkppwkpddd' : 'lpppppppppdd',
  awake ? 'lpwkppwkpddd' : 'lpkkppkkpddd',
  '.lpppppppdd.',
  '..rrrrrrrr..',
  '...lppppd...',
  '...lppppd...',
  '..lpprrpdd..',
  '..lpppppdd..',
  '..rrrrrrrd..',
  '.lppppppddd.',
  '.lppppppddd.',
], { c: '#f8d2ae', l: '#f0bc94', p: '#db8f68', r: '#b8604a', d: '#a04c40', w: '#fff8e0', k: '#2c1a28' });
const CONDOR = art([
  '......rrr...',
  '.....rrrkroo',
  '.....rrrrrro',
  '......rrr...',
  '....KKKKK...',
  '...kkkkkkk..',
  '..kkTTTkkkk.',
  '..kkT4Tkkkk.',
  '..kkTTTkkkk.',
  '..kkkkkkkkk.',
  '.kkkkkkkkk..',
  '.kkkkkkkk...',
  'kkkk.p.p....',
  'kk..pp.pp...',
], { k: '#2e2a38', K: '#8a8498', r: '#f0785a', o: '#fbe8c8', T: '#ffd23a', 4: '#2a2632', p: '#d8a0a0' });
const SNACKS = art([
  '......ttt..........',
  '....tTTTTt..f.f....',
  '...tTTTTTTtfffff...',
  '...tTTTTTTffFFkkf..',
  '...tTTTTTfFFFFlllk.',
  '....tTTTfFFFFFFll..',
  '.....tTTfFFFFFFf...',
  '..bbbbb.ffllllff...',
  '.bbbbbbb..yyy..ooo.',
  '.gGrrgGgg.yYy.oOooo',
  '.bbbbbbb.yyyyyooooo',
  '.eeeee.nnn.yy..ooo.',
], { t: '#8e6644', T: '#c4a07a', f: '#a87a50', F: '#c89a68', l: '#f4dfb8', k: '#1e1418', b: '#f0d49a', g: '#6ab04a', G: '#9ecb62', r: '#e84a4a', y: '#eebe48', Y: '#fff2a8', o: '#e8743a', O: '#ffc088', e: '#a8602e', n: '#e8c89c' });
const GINGERBREAD = art([
  '.......www.......',
  '.....wwwwwww.....',
  '...wwwbbbbbwww...',
  '.wwwbbbbbbbbbwww.',
  'wwbbbbbbbbbbbbbww',
  '..ggggggggggggg..',
  '..gwwggggggwwgg..',
  '..gwwggrrrgwwgg..',
  '..gggggrrrggggg..',
  '..gcggmrrrgcggm..',
], { w: '#ffffff', b: '#8a4a2a', g: '#cc8a4e', r: '#e03131', c: '#f783ac', m: '#69db7c' });
const GUMMY = (a, b) => art([
  '.b...b.',
  'bbb.bbb',
  '.bbbbb.',
  '.bkbkb.',
  '.bbbbb.',
  'bbbbbbb',
  'bbBBBbb',
  '.bBBBb.',
  '.bb.bb.',
], { b: a, B: b, k: '#3a2030' });
const STAR = art([
  '.....y.....',
  '....yYy....',
  '....yYy....',
  'yyyyYYYyyyy',
  '.yYYYYYYYy.',
  '..yYkYkYy..',
  '..yYYYYYy..',
  '.yYYYmYYYy.',
  '.yYYy.yYYy.',
  'yYy.....yYy',
  'yy.......yy',
], { y: '#f0a800', Y: '#ffe066', k: '#8a5a00', m: '#c87800' });

// ---------- Zion's walls ----------
const COTTON = pal('#cde886', '#9ecb62', '#6aa24c', '#3f7a44', '#27523c');
const PONDER = { leaf: pal('#a2c670', '#6a9c54', '#457e4c', '#2e5e44', '#1f4238'), trunk: pal('#c87a56', '#7a4438') };
/** Zion's sandstone from the crown down: cream, peach, then red, deepest at the foot. */
const ZWALL = pal('#fbeed4', '#f3deba', '#ecc49c', '#e09c74', '#cc7656', '#b05a48', '#8f403c');
/** One pixel of a Zion wall: t is how far down it is (0-1), k rows below its rim; lit from the left. */
function zwall(x, y, t, k, seed) {
  const flute = (i) => vnoise(i, 0, 13, seed) * 0.6 + vnoise(i, 0, 4.5, seed + 1) * 0.4; const f = flute(x); const df = flute(x + 1) - flute(x - 1);
  let c = dith(ZWALL, clamp((t + (vnoise(x, y, 10, seed + 2) - 0.5) * 0.1) * 6.2, 0, 6), x, y);
  if (df > 0.045) c = lit(c, 0.2); else if (df < -0.045) c = mixc(c, '#6a3040', 0.24); // buttresses
  if (f < 0.3) c = mixc(c, '#5a2838', 0.34); // a deep joint
  // desert varnish: dark streaks down from the rim
  const s = vnoise(x, 7, 3.4, seed + 3); const len = 0.25 + vnoise(x, 9, 7, seed + 4) * 0.6;
  if (s > 0.62 && t < len && bayer(x, y) < (1 - t / len) * 1.5) c = mixc(c, '#5a2c3e', 0.34);
  if ((y + Math.round(2 * vnoise(x, 0, 20, seed + 5))) % 11 === 0 && f > 0.34) c = mixc(c, '#8f403c', 0.16);
  return k === 0 ? C('#fff8e4') : k === 1 ? lit(c, 0.2) : c;
}
/** A row of Zion's temples: great rounded crowns on sloping shoulders, no two sides alike, with a long skirt of red rubble. */
function temples(p, base, o) {
  const { r } = o; let n = 0;
  const ease = (v) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
  for (let x = o.x0; x < o.x1; n += 1) {
    const w = Math.round(o.wide[0] + r() * (o.wide[1] - o.wide[0])); const H = Math.round(Math.min(112, base * (o.tall[0] + r() * (o.tall[1] - o.tall[0])))); const sd = o.seed + n * 17;
    const px = x + w * (0.3 + r() * 0.4); const crown = w * (0.1 + r() * 0.09); const dome = 3 + r() * 5;
    // each side goes down by its own two ledges, leaning, to a slope of rubble
    const side = () => { const d1 = crown + w * (0.05 + r() * 0.12); return { d1, h1: 0.66 + r() * 0.2, d2: d1 + w * (0.1 + r() * 0.16), h2: 0.4 + r() * 0.14 }; };
    const L = side(); const R = side(); const skirt = w * 0.8; const cx = x + w / 2;
    ridge(p, base, (i) => {
      const wob = 3 * (vnoise(i, 0, 9, sd + 1) - 0.5); const s = i < px ? L : R; const d = Math.abs(i - px) + wob; const q = w * 0.045 + 2; // q: how far a cliff leans out
      const top = 1 + (s.h1 - 1) * ease((d - crown) / q) + (s.h2 - s.h1) * ease((d - s.d1) / (q * 1.5)) - (s.h2 - 0.24) * ease((d - s.d2) / (q * 1.2));
      const rubble = 0.32 * Math.max(0, 1 - d / skirt);
      return Math.max(d < s.d2 + q * 1.2 ? H * top - 5 * clamp(d / s.d2, 0, 1) ** 2 : 0, H * rubble) + (d < crown + 2 ? dome * Math.sqrt(Math.max(0, 1 - (d / (crown + 2)) ** 2)) : 0) + 3 * vnoise(i, 0, 5, sd) - 1;
    }, (i, y, k) => {
      const t = 1 - (base - y) / H; const d = Math.abs(i - px); let c = zwall(i, y, clamp(t, 0, 1), k, sd);
      if (base - y < H * 0.32 * (1 - d / skirt) + 2 * vnoise(i, 0, 4, sd + 6)) c = vnoise(i, y, 5, sd + 7) > 0.56 ? mixc('#8ca468', '#6a8450', bayer(i, y)) : dith(pal('#d8906c', '#c07054', '#a85c4a'), vnoise(i, y, 7, sd + 8) * 2, i, y); // the skirt, with bushes on it
      if (i > cx + w * 0.22) c = mixc(c, '#6a3a5a', 0.24);
      return mixc(c, o.fadeTo, o.k);
    }, px - skirt, px + skirt);
    x += w + Math.round(o.gap[0] + r() * (o.gap[1] - o.gap[0]));
  }
}
/** The Emerald Pools' alcove at x: a wall that leans out over a wet green hollow, and two falls over its lip. */
function alcove(A, x) {
  const { fld, FS } = A; const H = Math.round(Math.min(FS - 14, 84)); const half = 62; const lip = Math.round(H * 0.6);
  const hgt = (i) => { const a = Math.abs(i) / half; return a > 1.12 ? 0 : a > 1 ? Math.round(H * 0.22 * (1.12 - a) / 0.12) : Math.round((a < 0.5 ? H : a < 0.76 ? H * 0.86 : a < 0.92 ? H * 0.66 : H * 0.38) + 3 * vnoise(x + i, 0, 8, 3)); };
  const roof = (i) => { const a = Math.abs(i + 2) / 46; return a >= 1 ? -1 : Math.round(lip * Math.sqrt(1 - a ** 2.6) + 1.5 * vnoise(x + i, 0, 6, 8)); };
  for (let i = -half - 8; i <= half + 8; i += 1) {
    const h = hgt(i); const rf = roof(i);
    for (let k = 0; k < h; k += 1) {
      const y = FS - 1 - k; const X = x + i; let c = zwall(X, y, 1 - k / H, h - 1 - k, 31);
      if (hgt(i - 1) < h - 4 && k >= hgt(i - 1)) c = lit(c, 0.3); else if (hgt(i + 1) < h - 4 && k >= hgt(i + 1)) c = mixc(c, '#5a2838', 0.5); else if (i > half * 0.5) c = mixc(c, '#6a3a5a', 0.2);
      if (k < rf) {
        // inside: deep shade under the roof, wet red rock lower down, and what grows where it drips
        const d = (rf - k) / Math.max(1, lip); const q = d * 4 + (bayer(X, y) - 0.5) * 0.9 - (i / 46) * 0.7;
        c = d < 0.045 ? C('#f8d2ae') : q < 0.7 ? C('#3a1a34') : q < 1.5 ? C('#5a2a3c') : q < 2.6 ? C('#7c3a42') : C('#9c4c48');
        if (vnoise(X, y, 6, 12) > 0.62 + d * 0.1 && d > 0.3) c = mixc(c, '#d8855a', 0.3);
        const g = vnoise(X, y * 1.3, 5, 13); const wet = k < lip * 0.42 ? 0.44 + (k / (lip * 0.42)) * 0.2 : 1; // the hanging garden, thickest at the bottom
        if (g > wet) c = bayer(X, y) < 0.3 ? COTTON[4] : g > wet + 0.14 ? COTTON[1] : COTTON[2];
        if (g > wet && h2(X, y, 14) > 0.95) c = C(h2(y, X, 15) < 0.55 ? '#ff5a3c' : '#ffd84a');
      }
      fld.set(X, y, c);
    }
  }
  // ferns hanging along the lip
  for (let i = -40; i < 40; i += 1) if (vnoise(x + i, 3, 5, 16) > 0.5) { const rf = roof(i); const n = 2 + Math.floor(h2(i, 1, 17) * 6); for (let k = 0; k < n; k += 1) fld.set(x + i, FS - rf + k, COTTON[k === 0 ? 0 : k < 3 ? 1 : k < 5 ? 2 : 3]); }
  // trees along the top
  for (const [i, h] of [[-26, 17], [-17, 12], [8, 15], [22, 11], [39, 13]]) { const t = pineTree(9, h, i + 60, PONDER); fld.stamp(t, x + i - 4, FS - hgt(i) - h + 2); }
  // the falls: a big one and a thin one, down from the rim, clear of the back wall
  for (const [i, w] of [[-13, 3], [18, 1]]) {
    const y0 = FS - hgt(i) + 1;
    for (let y = y0; y < FS; y += 1) for (let q = -w; q <= w; q += 1) { const e = Math.abs(q) === w; const n = h2(q, (y - y0) >> 2, 18); if (e && n < 0.35) continue; fld.set(x + i + q, y, n < 0.3 ? C('#9ce0de') : e ? C('#c8f0ee') : WHITE); }
    glow(fld, x + i, FS - 2, 6 + w * 4, WHITE, 0.95, 0.5);
    (A.live.falls ||= []).push([x + i - w, y0 + 2, w * 2 + 1, FS - y0 - 2]);
  }
}

// ---------- Buccaneer Bay ----------
const NAPPER = art([ // Bony Tony's cousin, asleep with an arm round the treasure
  '......kkkkk.................',
  '....kkkkKkkkk...............',
  '..kgggggggggggk.............',
  '....bBBBBBb.................',
  '...bBBBBBBBb....yYy.........',
  '...bkkBBkkBb..yYYyYyYy......',
  '...bBBBkBBBb.wwwwwwwwwww....',
  '....bBBBBBb..wWGWWWWGWWd....',
  '.....bkbkb.bBBBBbWWWGWwd....',
  '......bb..bBwWGWWBBbGWwd....',
  '..rrrrBBrrBrwggggkgggggd.bb.',
  '.rRRRbBRRbBRwWGWWkWWGWwdbBb.',
  '.rRRbBRRbBRrwWGWWWWWGWwd.bBb',
  '.rrRRRRRRRrbBBBBBBBBBBBBBBBb',
  '..rrrrrrrrr.bbbb.bbbb.bbbbb.',
], { k: PR.iron[1], K: PR.iron[3], g: PR.gold[2], b: PR.bone[1], B: PR.bone[3], y: PR.gold[2], Y: PR.gold[4], w: PR.tar[3], W: PR.tar[5], G: PR.gold[2], d: PR.tar[2], r: PR.red[1], R: PR.red[2] });
const CANDLE = art(['..y..', '.yYy.', '..Y..', '.www.', '.wWd.', '.wWd.', '.wWd.', 'ggggg'], { y: PR.lit[1], Y: PR.lit[2], w: PR.bone[4], W: PR.bone[3], d: PR.bone[1], g: PR.gold[1] });
const COIN = art(['.gYg.', 'gYHYo', 'gYYgo', '.goo.'], { g: PR.gold[2], Y: PR.gold[3], H: PR.gold[4], o: PR.gold[0] });
const PARROT = art([
  '...rrr....',
  '..rRRRr...',
  '..rwkRrh..',
  '..rRwhhh..',
  '..rRRr.h..',
  '.rRRRRr...',
  '.yYrRRr...',
  '.bByRRr...',
  '.bBBrr....',
  'bBBB.oo...',
  'bBb.......',
  'rRb.......',
  'rRr.......',
  'rR........',
  '.r........',
], { r: PR.red[2], R: PR.red[3], w: PR.bone[4], k: PR.iron[0], h: PR.iron[1], y: PR.gold[2], Y: PR.gold[3], b: '#1d5f9a', B: '#2f8ae0', o: PR.iron[2] });
const CANNON = art([
  '.kkkkk..................',
  'kKKKKKkkkkkkkkkkkkkkkkk.',
  'kLLLLLkLLLLLLLLKLLLLLKLk',
  'kKKKKKkKKKKKKKKkKKKKKkoo',
  'kKKmmKkKmmKKKKKkKKmKKkoo',
  '.kkkkkkkkmkkkkkkkkkkkkkk',
  '...wwwwwwwwwww..........',
  '..wKKwwwwwwKKwd.........',
  '..KkkKdddddKkkK.........',
  '...KK.......KK..........',
], { k: PR.iron[1], K: PR.iron[2], L: PR.iron[4], m: PR.leaf[3], o: PR.iron[0], w: PR.tar[4], d: PR.tar[2] });
const BIGANCHOR = art([
  '......kkk........',
  '.....kL.Lk.......',
  '......kkk........',
  '..wwwwwLKwwwww...',
  '..dddddLKddddd...',
  '.......LK........',
  '.......LK........',
  '.......LKm.......',
  '.L.....LKm.....L.',
  'LLK....LK.....LLK',
  '.LK....LK.....LK.',
  '.mLK...LK....LK..',
  '..mLKKLLKKKKLK...',
  '....LKKKKKKK.....',
  '.......kk........',
], { k: PR.iron[2], L: PR.iron[4], K: PR.iron[2], w: PR.tar[5], d: PR.tar[3], m: PR.leaf[3] });

// ---------- the looks ----------
export { GREENS, BARK, PALM, JUNGLE, SPRUCE, seedOf };

export const LOOKS = {
  // ----- Forest Lake
  trees: {
    sky: ['#3d8fe6', '#56a9f5', '#84cbff', '#b6e2ff', '#e2f4ff'],
    wintersky: ['#7c9cc4', '#a2bcda', '#c8d8ea', '#e6ecf4', '#f6f2ec'],
    haze: '#cfe9fb',
    clouds: { tones: ['#ffffff', '#f1f8ff', '#d5e6f8', '#b4cdea'], n: 5 },
    flowers: ['#ffffff', '#ffd43b', '#f783ac'],
    moss: '#4c9a3c',
    back(A) {
      const { sky, FS, snowy, autumn } = A; const hz = C(snowy ? '#e6ecf4' : this.haze); // (autumn: the sled and bike hills, js/hillart.js)
      const far = snowy ? pal('#f4f8fc', '#dfe8f2', '#c2d0e2', '#a4b6ce') : autumn ? pal('#f0c878', '#e0a658', '#c88a48', '#a87040') : pal('#8cc88a', '#6eb47c', '#5aa070', '#4c8e68');
      const near = snowy ? pal('#ffffff', '#e6eef8', '#b8c8dc', '#8a9cb8') : autumn ? pal('#ffc868', '#ee9c3c', '#d0782a', '#a85a24') : pal('#84cc66', '#58ac58', '#42944e', '#327c46');
      woodedHills(sky, FS, { amp: 46, low: 0.5, scale: 120, seed: 11, cols: fade(far, hz, 0.5), bump: 1.5 });
      woodedHills(sky, FS, { amp: 30, low: 0.45, scale: 70, seed: 23, cols: fade(near, hz, 0.22) });
    },
    far(A) {
      const { fld, FS, BX, FW, r, snowy } = A;
      const back = { leaf: snowy ? fade(FROST, '#5a6a88', 0.22) : fade(GREENS, '#2a6a70', 0.3), trunk: fade(BARK, '#2a4a50', 0.4) };
      const front = { leaf: snowy ? FROST : GREENS, trunk: BARK };
      const pines = { leaf: snowy ? fade(SPRUCE, '#5a6a88', 0.2) : fade(GREENS, '#1c4a50', 0.35), trunk: BARK };
      // the back row: a wall of forest
      for (let x = BX - 20; x < FW + 10;) {
        const pine = r() < 0.3; const h = pine ? 30 + Math.floor(r() * 14) : 24 + Math.floor(r() * 12); const w = pine ? 13 + Math.floor(r() * 4) : 18 + Math.floor(r() * 10);
        fld.stamp(pine ? pineTree(w, h, seedOf(r), pines, { snow: snowy }) : crownTree(w, h, seedOf(r), back), x, FS - 4 - h + Math.floor(r() * 2));
        x += Math.round(w * (0.5 + r() * 0.3));
      }
      // the far bank: a low rise of grass, lighter along its top
      const bank = snowy ? pal('#ffffff', '#b4c4dc', '#d3deee', '#eef3fa') : pal('#a4dc5a', '#2c7a34', '#3c9a3c', '#58b84e');
      strip(A, (x) => 4 + 1.5 * vnoise(x, 3, 30, 5), (x, k, h) => (k === h - 1 ? bank[0] : k === 0 ? bank[1] : h2(x, k, 3) < 0.2 ? bank[2] : bank[3]));
      A.along(0.6, (x) => { fld.stamp(CABIN(snowy), x, FS - 4 - 10); for (const [dx, dy] of [[12, -3], [13, -5], [12, -7], [14, -9]]) fld.set(x + dx, FS - 14 + dy, mixc('#ffffff', '#b6e2ff', 0.2)); });
      // the front row: trees and bushes standing apart, a pine here and there
      for (let x = BX + 6 + Math.floor(r() * 20); x < FW + 10;) {
        const kind = r();
        if (kind < 0.5) { const w = 16 + Math.floor(r() * 10); const h = 20 + Math.floor(r() * 12); fld.stamp(crownTree(w, h, seedOf(r), front), x, FS - 4 - h); x += w + 4 + Math.floor(r() * 40); }
        else if (kind < 0.72) { const w = 12 + Math.floor(r() * 3); const h = 26 + Math.floor(r() * 10); fld.stamp(pineTree(w, h, seedOf(r), { leaf: snowy ? SPRUCE : GREENS, trunk: BARK }, { snow: snowy }), x, FS - 4 - h); x += w + 6 + Math.floor(r() * 40); }
        else { const w = 10 + Math.floor(r() * 8); const h = 6 + Math.floor(r() * 4); fld.stamp(crownTree(w, h, seedOf(r), front, { crown: 1, trunk: 0 }), x, FS - 3 - h); x += w + 4 + Math.floor(r() * 30); }
      }
      // reeds at the water's edge
      const rc = snowy ? pal('#8a7a5a', '#a89a70', '#c8b88a', '#5a4026') : pal('#4c8a3a', '#6cb04a', '#9cd060', '#6a4426');
      if (!A.dry) for (let x = BX + 30 + Math.floor(r() * 30); x < FW; x += 50 + Math.floor(r() * 70)) reeds(fld, x, FS - 1, 3 + Math.floor(r() * 4), 10, x, rc);
    },
    frame(A) {
      const { fld, top, snowy, edge: e } = A;
      if (snowy) { fld.stamp(bareTree(110, 120, 5, pal('#8a6a54', '#4a3428'), { snow: true, depth: 5, trunk: 0.4 }), e - 42, top - 117); return; }
      trunk(fld, e + 12, top - 66, top + 1, 9, 13, pal('#9a6a3e', '#7a4e2c', '#523420'), 3);
      fld.stamp(crownTree(100, 76, 7, { leaf: GREENS, trunk: BARK }, { crown: 1, trunk: 0, lobes: 16 }), e - 38, top - 122);
    },
    secret(A, cx, cy) {
      // a mole asleep in its burrow
      const { fld } = A; const dark = C('#2e2018');
      for (let i = 0; i < 46; i += 1) fld.rect(cx - 13 - i, cy + 1 + Math.round(Math.sin(i * 0.2) * 4 - i * 0.3), 1, 5, dark);
      hollow(fld, cx, cy, 15, 8, dark, C('#4e3826'));
      fld.stamp(MOLE, cx - 8, cy - 2);
      const z = C('#e8dcc8');
      for (const [zx, zy] of [[7, -6], [11, -11]]) { fld.rect(cx + zx, cy + zy, 3, 1, z); fld.set(cx + zx + 1, cy + zy + 1, z); fld.rect(cx + zx, cy + zy + 2, 3, 1, z); }
    },
  },

  // ----- Castle Moat
  castle: {
    sky: ['#4f86e4', '#6ea4f6', '#a3c6ff', '#d2e2ff', '#f4eaf2'],
    wintersky: ['#7c98c8', '#a4b8dc', '#ccd8ec', '#e8ecf4', '#f8f0ee'],
    haze: '#dfe6fb',
    clouds: { tones: ['#ffffff', '#f3f6ff', '#d8e0f8', '#b8c4ea'], n: 4 },
    flowers: ['#ffffff', '#ff8787', '#b197fc'],
    stone: ['#c4cad2', '#9aa0aa', '#5e646e'],
    back(A) {
      const { sky, FS, VW, snowy, autumn } = A; const hz = C(this.haze);
      softHills(sky, FS, { amp: 40, low: 0.4, scale: 130, seed: 4, cols: fade(snowy ? pal('#ffffff', '#f0f4fa', '#d8e2f0', '#bccadf') : autumn ? pal('#f0dc98', '#e0c47c', '#ccaa68', '#b08e58') : pal('#b8e0a0', '#98cc8c', '#7ab880', '#64a474'), hz, 0.45) });
      woodedHills(sky, FS, { amp: 24, low: 0.4, scale: 60, seed: 9, cols: fade(snowy ? pal('#ffffff', '#e6eef8', '#b8c8dc', '#8a9cb8') : autumn ? pal('#ffc868', '#ee9c3c', '#d0782a', '#a85a24') : pal('#84cc66', '#58ac58', '#42944e', '#327c46'), hz, 0.25) });
      // the keep, far behind the wall
      const st = fade(pal('#e4e8f0', '#c2c8d4', '#989eb0', '#6c7288'), hz, 0.3); const roof = fade(snowy ? pal('#ffffff', '#e4ecf8', '#c0cce0') : pal('#9a7af0', '#7048e8', '#4c2cb0'), hz, 0.25);
      const k = Math.min(1, (FS - 22) / 74); const s = (v) => Math.round(v * k); // (a low sky: a lower keep)
      for (let x0 = Math.round(VW * 0.6); x0 < sky.w; x0 += Math.round(VW * 1.1)) {
        tower(sky, x0, FS, 44, s(46), st, null, { windows: [[8, s(30), 0], [20, s(34), 1], [32, s(30), 0], [14, s(44), 0], [26, s(44), 1]] });
        tower(sky, x0 - 10, FS, 13, s(60), st, roof, { windows: [[5, s(50), 1], [5, s(36), 0]] });
        tower(sky, x0 + 41, FS, 13, s(54), st, roof, { windows: [[5, s(44), 0]], flag: '#f783ac' });
        tower(sky, x0 + 15, FS, 14, s(74), st, roof, { windows: [[6, s(64), 1], [6, s(52), 0]], flag: '#ffd43b' });
      }
    },
    far(A) {
      const { fld, FS, BX, FW, r, snowy } = A;
      const st = pal('#c8ced8', '#a2a8b4', '#7a808e', '#565c6c'); const roof = snowy ? pal('#ffffff', '#e4ecf8', '#c0cce0') : pal('#8a68ee', '#6a44dc', '#4a2aa8');
      // the wall across the moat: battlements, courses of stone, damp and green where it meets the water
      for (let x = BX - 4; x < FW; x += 1) {
        const hgt = 20 + (x % 10 < 5 ? 4 : 0);
        for (let k = 0; k < hgt; k += 1) {
          const stag = (Math.floor(k / 5) % 2) * 5;
          let c = k === hgt - 1 ? st[0] : st[1];
          if (k % 5 === 4 && k < 20) c = st[2]; else if ((x + stag) % 10 === 0 && k < 20) c = mixc(st[1], st[2], 0.6);
          else if (h2(Math.floor((x + stag) / 10), Math.floor(k / 5), 3) < 0.25) c = mixc(st[1], st[0], 0.35);
          if (!A.dry && k < 4 && bayer(x, k) < 0.75 - k * 0.15) c = mixc(c, '#3a5a48', 0.6);
          if (x % 10 === 4 && k >= 20) c = st[2];
          fld.set(x, FS - 1 - k, c);
        }
      }
      // ivy hanging over the top here and there
      for (let x = BX + 20 + Math.floor(r() * 60); x < FW; x += 60 + Math.floor(r() * 110)) for (let i = 0; i < 16; i += 1) { const len = 3 + Math.floor(h2(x, i, 2) * 12 * Math.sin((Math.PI * (i + 0.5)) / 16)); for (let k = 0; k < len; k += 1) fld.set(x + i, FS - 20 + k - (h2(x + i, 1, 4) < 0.4 ? 1 : 0), (snowy ? FROST : GREENS)[1 + Math.floor(h2(x + i, k, 6) * 3.4)]); }
      // towers along it, one with a water gate
      const tk = Math.min(1, (FS - 34) / 40); const ts = (v) => Math.round(v * tk); // (a low sky: lower towers)
      A.along(0.3, (x, rr) => {
        tower(fld, x, FS, 22, ts(40), st, roof, { windows: [[6, ts(30), 1], [14, ts(30), 0], [10, ts(18), 0]], flag: rr() < 0.5 ? '#f783ac' : '#ffd43b' });
        if (!A.dry) for (let k = 0; k < 4; k += 1) fld.rect(x + 1, FS - 1 - k, 20, 1, mixc(st[2], '#3a5a48', 0.5));
      });
      A.along(0.78, (x) => {
        tower(fld, x, FS, 22, ts(34), st, roof, { windows: [[10, ts(26), 1]] });
        // a low arch where the moat runs in under the wall, with a grating (on dry land: a door)
        for (let k = 0; k < 9; k += 1) for (let i = 0; i < 12; i += 1) if (k < 6 || Math.hypot(i - 5.5, k - 5) < 5.6) fld.set(x + 5 + i, FS - 1 - k, A.dry ? (i === 0 || i === 11 || k > 7 ? C('#3a2a1e') : i % 4 === 3 ? C('#6a4a2e') : C('#8a6238')) : i % 3 === 1 ? C('#3c4250') : C('#1e2230'));
        if (A.dry) fld.rect(x + 13, FS - 5, 2, 2, C('#fcc419'));
      });
    },
    frame(A) {
      // the corner of a near tower, with a torch on it
      const { fld, top, snowy, edge: e } = A; const st = pal('#d2d8e0', '#aeb4c0', '#848a98', '#5a6070');
      for (let y = 0; y <= top + 2; y += 1) for (let x = 0; x < 20; x += 1) {
        const k = top + 2 - y; const stag = (Math.floor(k / 8) % 2) * 7;
        let c = x > 15 ? st[2] : st[1];
        if (k % 8 === 7) c = st[3]; else if ((x + stag) % 14 === 0) c = mixc(c, st[3], 0.55); else if (k % 8 === 6 || (x + stag) % 14 === 1) c = mixc(c, st[0], 0.4);
        if (h2(Math.floor((x + stag) / 14), Math.floor(k / 8), 8) < 0.2) c = mixc(c, st[2], 0.3);
        fld.set(e + x, y, c);
      }
      // a narrow window and the torch
      fld.rect(e + 7, top - 62, 3, 9, C('#2a2a3c')); fld.rect(e + 7, top - 63, 3, 1, st[3]);
      const ty = top - 36;
      fld.rect(e + 20, ty, 4, 2, C('#4a3a2a')); fld.rect(e + 23, ty - 5, 2, 6, C('#6a4a2a'));
      A.live.torch = [e + 24, ty - 6];
      // ivy at its foot
      for (let i = 0; i < 22; i += 1) { const len = 4 + Math.floor(h2(i, 3, 9) * 14); for (let k = 0; k < len; k += 1) if (h2(i, k, 10) < 0.8) fld.set(e + i, top - k, (snowy ? FROST : GREENS)[1 + Math.floor(h2(i, k, 11) * 3.4)]); }
    },
    earth(A, L) {
      // the moat's bank is built of stone under its turf
      const soilc = C('#5e4a34'); const st = [lit(L[2], 0.14), L[2], lit(L[2], -0.14), lit(L[2], -0.36)];
      return (x, y, d) => {
        if (d < 8 + bayer(x, y) * 3) return h2(x, y, 3) < 0.05 ? lit(soilc, -0.2) : soilc;
        const k = d - 8; const row = Math.floor(k / 9); const off = row % 2 ? 8 : 0; const bx = (x + off) % 16; const by = k % 9;
        if (by === 0 || bx === 0) return st[3];
        const v = h2(Math.floor((x + off) / 16), row, 5);
        let c = v < 0.3 ? st[2] : v > 0.75 ? st[0] : st[1];
        if (by === 1 || bx === 1) c = lit(c, 0.14); else if (by === 8 || bx === 15) c = lit(c, -0.1);
        if (h2(x, y, 6) < 0.03) c = lit(c, -0.15);
        return c;
      };
    },
    stones: 0,
    secret(A, cx, cy) {
      // a walled-up vault, and who lives in it
      const { fld } = A; const dark = C('#1e1a2c');
      for (let dy = -14; dy <= 9; dy += 1) for (let dx = -12; dx <= 12; dx += 1) if (dy > -5 || Math.hypot(dx, dy + 5) <= 12) fld.set(cx + dx, cy + dy, dy > 6 ? C('#3a3448') : dark);
      fld.stamp(GHOST, cx - 4, cy - 6);
      for (const [dx, dy] of [[-11, -8], [-10, -7], [-9, -7], [-10, -9], [-8, -6]]) fld.set(cx + dx, cy + dy, C('#8a88a0')); // a cobweb in the corner
    },
    bed(A) {
      // coins somebody wished on
      const { fld, BX, FW, bedF, Z, g } = A; const r = rng(8);
      for (let x = BX + 60; x < Math.min(FW, g.deepX * Z) - 20; x += 50 + Math.floor(r() * 90)) { const y = bedF(x) - 1; fld.rect(x, y, 3, 1, C('#fcc419')); fld.set(x, y, C('#fff3bf')); fld.rect(x, y + 1, 3, 1, C('#b8860b')); }
    },
  },

  // ----- Sunset Lagoon
  palms: {
    sky: ['#4a2c7a', '#8c3f86', '#d85a6a', '#f58a4a', '#ffb85a', '#ffe08a'],
    haze: '#ffc878',
    clouds: { tones: ['#8a5490', '#c0648c', '#f08a78', '#ffc890'], n: 4, flat: 0.3, thick: 0.6, wide: 1.3 },
    turf: 'sand',
    stone: ['#fff0d0', '#e8c890', '#b88a50'],
    back(A) {
      const { sky, FS, VW } = A; const sx = Math.round(VW * 0.68);
      glow(sky, sx, FS - 4, 70, C('#ffd070'), 0.55, 0.7); glow(sky, sx, FS - 4, 38, C('#ffe9a0'), 0.8, 0.8);
      // the sun going down, striped by thin clouds
      for (let y = FS - 26; y < FS; y += 1) for (let x = sx - 22; x <= sx + 22; x += 1) {
        if (Math.hypot(x - sx, y - (FS - 4)) > 22) continue;
        const k = FS - y; if (k === 7 || k === 8 || k === 13) continue;
        sky.set(x, y, k > 16 ? C('#fff8d8') : k > 9 ? C('#ffec9a') : C('#ffd066'));
      }
      // the far sea, with the sun's path on it, and islands a long way off
      ridge(sky, FS - 4, (x) => Math.max(0, 22 * vnoise(x, 0, 80, 7) - 13), (x, y, k) => (k === 0 ? C('#b06a9c') : C('#8a4a8c')));
      for (let y = FS - 5; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) {
        let c = y === FS - 5 ? C('#b8607a') : mixc('#e8845a', '#3bc9db', (y - (FS - 5)) / 6);
        if (Math.abs(x - sx) < 26 + (y - FS + 5) * 3 && h2(x >> 1, y, 3) < 0.6) c = h2(x >> 1, y, 4) < 0.5 ? C('#fff4c0') : C('#ffd880');
        sky.set(x, y, c);
      }
    },
    far(A) {
      const { fld, FS, BX, FW, VW, r } = A; const P = { leaf: fade(PALM, '#ff9a4a', 0.12), trunk: pal('#b8865a', '#7a5438') };
      // sandbars with palms on them; between them the open sea
      const bars = []; for (let c = BX + (VW - BX) * 0.52; c < FW + 60; c += VW * (0.55 + r() * 0.3)) bars.push([Math.round(c), Math.round((VW - BX) * (0.13 + r() * 0.1))]);
      const hgt = (x) => { let h = 0; for (const [c, half] of bars) { const e = 1 - ((x - c) / half) ** 2; if (e > 0) h = Math.max(h, 6.5 * Math.sqrt(e)); } return h; };
      bars.forEach(([c, half], n) => {
        const k = 2 + Math.floor(r() * 3);
        for (let i = 0; i < k; i += 1) { const px = c - half * 0.6 + ((half * 1.2) * (i + r() * 0.6)) / k; const h = 30 + Math.floor(r() * 18); const lean = (r() - 0.5) * 0.5; const pic = palmTree(34, h, seedOf(r), P, lean); fld.stamp(pic, Math.round(px - (lean >= 0 ? 34 * 0.29 : 34 * 0.71)), FS - Math.round(hgt(px)) - h + 2); }
        if (n === 0) fld.stamp(HUT, c - half - 4, FS - 12);
      });
      strip(A, hgt, (x, k, h) => (k === h - 1 ? C('#ffe9b8') : k === 0 ? C('#c9965a') : h2(x, k, 2) < 0.15 ? C('#e0b070') : C('#f3c98b')));
      for (const [c, half] of bars) for (let x = c - half + 6; x < c + half - 6; x += 9 + Math.floor(r() * 14)) { const y = FS - Math.round(hgt(x)); for (let i = -1; i <= 1; i += 1) for (let k = 0; k < 3 - Math.abs(i); k += 1) fld.set(x + i * 2, y - k, PALM[2 + Math.abs(i)]); }
    },
    frame(A) {
      const { fld, top, edge: e } = A;
      fld.stamp(palmTree(104, 108, 21, { leaf: PALM, trunk: pal('#c0906a', '#7a5438') }, 0.44, 4), e - 14, top - 106);
    },
    props(A) {
      const { fld, top, at } = A;
      fld.stamp(SANDCASTLE, at(0.56), top - 8); fld.stamp(STARFISH, at(0.3), top - 3); fld.stamp(SHELL, at(0.82), top - 2);
    },
    earth(A, L) {
      const s = [lit(L[0], 0.12), L[0], L[1], mixc(L[1], L[2], 0.6), L[2]];
      return (x, y, d0) => {
        const d = d0 + 9 * (vnoise(x, 0, 70, 51) - 0.5) + 2 * (vnoise(x, y, 8, 52) - 0.5);
        const band = Math.max(0, Math.floor(d / 13)); const f = wrap(d / 13, 1);
        let c = s[Math.min(4, 1 + (band % 2) + Math.floor(band / 3))];
        if (f < 0.12) c = lit(c, 0.1);
        const hsh = h2(x, y, 53);
        if (hsh < 0.03) c = lit(c, -0.14); else if (hsh > 0.996) c = C('#fff4e6'); // a bit of shell
        return c;
      };
    },
    secret(A, cx, cy) {
      const { fld } = A;
      hollow(fld, cx, cy, 12, 7, C('#8a6238'), C('#a87c48'));
      fld.stamp(CHEST, cx - 6, cy - 4);
      for (const [dx, dy] of [[-10, 4], [-8, 5], [8, 4], [10, 5], [7, 5]]) { fld.set(cx + dx, cy + dy, C('#fcc419')); fld.set(cx + dx, cy + dy - 1, C('#fff3bf')); }
    },
    bed(A) { sandBed(A, ['#fff0c8', '#d0a060']); },
  },

  // ----- the Old Bridge, in the Florida Keys
  keys: {
    sky: ['#2b98dc', '#4cb8ec', '#86d8f4', '#c4eef2', '#fdf0dc'],
    haze: '#d8f0ec',
    clouds: { tones: ['#ffffff', '#fff8f2', '#e4e8fa', '#bccaec'], n: 4, thick: 1.15 },
    turf: 'sand',
    stone: ['#fffdf4', '#dcc6b0', '#9c8494'],
    back(A) {
      const { sky, FS, VW } = A; const hz = C(this.haze); const r = rng(23); const H = FS - 9; // the horizon
      // thunderheads standing far out over the ocean, pink underneath
      for (let x = 30; x < sky.w; x += 150 + Math.floor(r() * 110)) { const w = 54 + Math.floor(r() * 36); const h = Math.min(Math.round(w * 0.4), H - 6); const tones = fade(pal('#ffffff', '#fff4ec', '#fcdcdc', '#d8c8e4'), hz, 0.25); sky.stamp(cloudPic(Math.round(w * 0.6), Math.round(h * 0.8), seedOf(r), tones, 0.2), x + Math.round(w * 0.22), H - Math.round(h * 1.4)); sky.stamp(cloudPic(w, h, seedOf(r), tones, 0.4), x, H - h + 2); }
      // low mangrove keys on the horizon
      ridge(sky, H + 1, (x) => Math.max(0, 15 * vnoise(x, 0, 52, 17) - 8) + (vnoise(x, 0, 52, 17) > 0.54 ? 1.5 * vnoise(x, 0, 4, 18) : 0), (x, y, k) => (k === 0 ? C('#98d0b0') : k < 3 ? C('#6cb4a0') : C('#509a94')));
      // the sea: deep blue far out, then the pale green of the flats
      const band = pal('#2a84c4', '#2f9cd0', '#46bcd6', '#6cd4d4', '#92e4d8');
      for (let y = H; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) { let c = dith(band, ((y - H) / 9) * 4.6, x, y); const k = h2(x >> 2, y, 6); if (k < 0.05) c = C('#e4fcf6'); else if (k > 0.93) c = lit(c, 0.16); sky.set(x, y, c); }
      // the old railroad bridge: arch after arch across the sea, and a gap where the boats go through
      const S = 22; const deck = Math.min(20, Math.round(FS * 0.42)); const y0 = FS - 3 - deck; const st = fade(pal('#fffaf0', '#e4dcd4', '#c0b4b8', '#8c8498'), hz, 0.14);
      const gap = Math.round(VW * 0.46); const gapW = S * 1.6;
      for (let x = 0; x < sky.w; x += 1) {
        const g = ((x - gap) % 420 + 420) % 420; if (g < gapW) continue; // (one gap in a view)
        const broken = Math.min(g - gapW, 420 - g); const top = y0 + (broken < 3 ? Math.round(h2(x, 1, 8) * 3) : 0);
        const u = ((x % S) + S) % S; const half = (S - 5) / 2; const d = Math.abs(u - S / 2);
        const arch = d < half ? y0 + 5 + Math.round((half - Math.sqrt(half * half - d * d)) * 0.95) : 999; // the arch's crown
        for (let y = top; y < FS - 1; y += 1) {
          if (y >= arch) { if (y < arch + 2 && u > S / 2 - 1) sky.set(x, y, st[3]); continue; }
          let c = y === y0 ? st[0] : y === y0 + 2 ? st[3] : y < y0 + 4 ? st[1] : d >= half && u > S / 2 ? st[1] : d >= half ? st[2] : st[1];
          if (y > FS - 5) c = mixc(c, '#4a9a94', 0.4); else if (h2(x, y, 9) < 0.06) c = lit(c, -0.12);
          sky.set(x, y, c);
        }
        if (broken > 3) { if (x % 5 === 0) { sky.set(x, y0 - 1, st[3]); sky.set(x, y0 - 2, st[3]); } sky.set(x, y0 - 3, C('#c4705c')); } // the rusty rail
        if (d >= half && h2(x, 2, 9) < 0.7) sky.set(x, FS - 1, C('#f0fffa'));
      }
      A.drifters = [{ pic: SAILBOAT.canvas(), x: Math.round(VW * 0.5), y: FS - 10, v: -1.1 }];
    },
    far(A) {
      // mangrove keys close by, standing on their roots; sand bars; the great striped buoy
      const { fld, FS, BX, FW, VW, r } = A;
      const leaf = pal('#c4e488', '#86ba62', '#4c9054', '#2a5a44', '#1c3f3a'); const root = pal('#b87a5c', '#6a3c3a');
      const buoys = []; A.along(0.62, (x) => buoys.push(x)); // the buoys stand in open water
      for (let x = BX + (VW - BX) * 0.22; x < FW; x += VW * (0.28 + r() * 0.24)) {
        const n = 2 + Math.floor(r() * 3); let X = Math.round(x);
        const wide = n * 13 + 12;
        if (buoys.some((q) => q > X - 22 && q < X + wide + 14)) continue;
        for (let i = -6; i < wide; i += 1) { const h = 1 + Math.round(1.3 * Math.sin((Math.PI * (i + 6)) / (wide + 6)) + 0.5 * vnoise(X + i, 0, 6, 3)); for (let k = 0; k < h; k += 1) fld.set(X + i, FS - 1 - k, k === h - 1 ? C('#fffaea') : C('#dcc6a4')); }
        for (let i = 0; i < n; i += 1) {
          const w = 17 + Math.floor(r() * 9); const h = 13 + Math.floor(r() * 7); const mx = X + (w >> 1);
          for (let q = -3; q <= 3; q += 1) for (let k = 0; k < 8; k += 1) fld.set(mx + Math.round(q * 2.1 * Math.sqrt((8 - k) / 8) + q * 0.5), FS - 1 - k, root[q < 0 ? 0 : 1]);
          fld.stamp(crownTree(w, h, seedOf(r), { leaf, trunk: root }, { crown: 1, trunk: 0 }), X, FS - 6 - h); X += Math.round(w * 0.62);
        }
        if (r() < 0.55) { fld.stamp(GULL, X + 14, FS - 6); }
      }
      // (it looks just like some giant's fishing bobber)
      A.along(0.62, (x) => { fld.stamp(BUOY, x, FS - 11); for (let i = -3; i < 14; i += 1) if (h2(i, x, 4) < 0.7) fld.set(x + i, FS - 1, C('#f4fffb')); });
    },
    frame(A) {
      // the foot of the old bridge: a pier of worn concrete, its broken deck, and a pelican that has time
      const { fld, top, edge: e } = A; const st = pal('#fffaee', '#e4dacc', '#c0b2ac', '#8e8290', '#62586e'); const rust = pal('#e09468', '#b0604c', '#6e3a40');
      const dk = top - Math.min(66, top - 28); // (a low sky: a lower deck, so the pelican shows)
      for (let y = dk; y <= top + 2; y += 1) for (let x = 0; x < 58; x += 1) {
        const k = y - dk; let c = null;
        const jag = 48 + Math.round(3 * Math.sin(k * 0.9) + 4 * h2(0, k >> 2, 9));
        if (k < 9) { if (x < jag) c = k === 0 ? st[0] : k < 4 ? st[1] : k === 4 ? st[4] : k === 8 ? st[3] : st[2]; }
        else { // the pier, and the spring of the arch that leaned on it
          const arc = 22 + Math.max(0, 22 - Math.sqrt(Math.max(0, 22 ** 2 - Math.max(0, 22 - (k - 9)) ** 2)));
          const edge = k < 31 ? arc + (k < 10 ? 3 : 0) : 22;
          if (x < edge) { c = x < 3 ? st[0] : x > edge - 4 ? st[3] : x > edge - 9 ? st[2] : st[1]; if (k % 14 === 12) c = mixc(c, st[4], 0.4); }
        }
        if (!c) continue;
        const v = vnoise(x, y, 9, 31) * 0.6 + vnoise(x * 2, y * 0.4, 6, 32) * 0.4; if (v > 0.63) c = mixc(c, st[3], 0.4); else if (h2(x, y, 33) < 0.03) c = lit(c, -0.2); // rain streaks and holes
        fld.set(e + x, y, c);
      }
      // rusty bars sticking out of the broken end, and the rail along the deck
      for (const [y, n] of [[dk + 2, 7], [dk + 6, 5]]) for (let i = 0; i < n; i += 1) fld.set(e + 50 + i, y + (i > n - 3 ? 1 : 0), rust[i % 2 ? 1 : 0]);
      for (let x = 0; x < 40; x += 1) { fld.set(e + x, dk - 9, rust[0]); fld.set(e + x, dk - 8, rust[2]); fld.set(e + x, dk - 5, rust[1]); }
      for (let x = 4; x < 42; x += 12) for (let k = 1; k <= 10; k += 1) { fld.set(e + x, dk - k, rust[0]); fld.set(e + x + 1, dk - k, rust[2]); }
      fld.stamp(PELICAN, e + 18, dk - 27);
      // sea grape at its foot
      const lf = pal('#c4ec88', '#6cb658', '#2c7a4a', '#17443c');
      for (const [cx, cy, R] of [[24, 4, 5], [30, 2, 4], [18, 9, 4], [35, 4, 3], [27, 10, 4]]) for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) { const d = Math.hypot(i, j); if (d > R + 0.3) continue; fld.set(e + cx + i, top - cy + j, d > R - 0.7 ? lf[3] : i === 0 || j === i ? C('#e08a7a') : i + j < -1 ? lf[0] : i + j > 3 ? lf[2] : lf[1]); }
    },
    props(A) {
      const { fld, top, at } = A; const r = rng(5);
      fld.stamp(CONCH, at(0.72), top - 4); fld.stamp(CRAB, at(0.9), top - 4); fld.stamp(STARFISH, at(0.56), top - 3);
      const sp = pal('#c4e488', '#6cb658', '#2c7a4a');
      for (const f of [0.48, 0.64, 0.82]) for (let i = -3; i <= 3; i += 1) { const h = 3 + Math.floor(r() * 5) - Math.abs(i); for (let k = 0; k < h; k += 1) fld.set(at(f) + i + (k > 3 ? Math.sign(i) : 0), top - 1 - k, sp[(i + 3 + (k > h - 2 ? 0 : 1)) % 3]); }
    },
    earth(A, L) {
      // key limestone: an old coral reef that came up out of the sea, with the corals still in it
      const s = [lit(L[0], 0.2), L[0], L[1], mixc(L[1], L[2], 0.55), L[2], lit(L[2], -0.22)];
      return (x, y, d0) => {
        const d = d0 + 8 * (vnoise(x, 0, 60, 51) - 0.5);
        if (d < 11 + bayer(x, y) * 3) return h2(x, y, 53) < 0.05 ? s[2] : s[1];
        const v = vnoise(x, y * 1.4, 34, 55); const c = v > 0.6 + bayer(x, y) * 0.06 ? s[2] : v < 0.34 + bayer(x, y) * 0.06 ? s[4] : s[3];
        // round corals, seen in the cut: rings with rays, each somewhere in its own cell, the rows shifted
        const CS = 38; const gy = Math.floor(y / CS); const sx = Math.floor(h2(gy, 7, 60) * CS); const gx = Math.floor((x + sx) / CS);
        if (h2(gx, gy, 61) < 0.55) {
          const R = 4 + h2(gx, gy, 62) ** 1.6 * 8; const free = CS - 2 * R - 2; const dx = x + sx - (gx * CS + R + 1 + h2(gx, gy, 63) * free); const dy = y - (gy * CS + R + 1 + h2(gx, gy, 64) * free); const q = Math.hypot(dx, dy * 1.15);
          if (q < R) {
            if (q > R - 1.2) return dx + dy < 0 ? s[0] : s[5];
            const wob = Math.sin(dx * 1.1 + 2.2 * Math.sin(dy * 0.7 + gx)) + Math.sin(dy * 1.3 + 1.7 * Math.sin(dx * 0.6 + gy));
            return h2(gx, gy, 65) < 0.5 ? (wob > 0.35 ? s[4] : s[1]) : Math.floor(Math.atan2(dy, dx) * 3.2 + 40) % 2 && q > 2 ? s[4] : s[1];
          }
        }
        return h2(x, y, 54) < 0.04 ? s[5] : h2(x, y, 56) > 0.975 ? s[1] : c;
      };
    },
    secret(A, cx, cy) {
      // one of Hemingway's six-toed cats, asleep in a cool hollow, dreaming about fish
      const { fld } = A;
      hollow(fld, cx, cy, 15, 9, C('#5a4458'), C('#8a7078'));
      fld.stamp(SLEEPCAT, cx - 9, cy - 3); fld.stamp(FISHBONE, cx + 1, cy - 7);
    },
    bed(A) {
      sandBed(A, ['#fffdf4', '#c2a888']);
      // turtle grass in short meadows, a conch here and there, a little coral
      const { fld, BX, FW, bedF, g, Z } = A; const r = rng(29); const gr = pal('#8ad070', '#3a9a68', '#22705c'); const end = Math.min(FW, (g.deepX - 8) * Z);
      for (let x = BX + 26 + Math.floor(r() * 20); x < end; x += 44 + Math.floor(r() * 60)) {
        const n = 16 + Math.floor(r() * 26);
        for (let i = 0; i < n; i += 2) { const h = 3 + Math.floor(r() * 6 * Math.sin((Math.PI * (i + 1)) / (n + 1)) + 1); const b = r() < 0.5 ? 1 : 0; for (let k = 0; k < h; k += 1) fld.set(x + i + (k > 3 ? b : 0), bedF(x + i) - k, k === h - 1 ? gr[0] : gr[1 + (i >> 1) % 2]); }
        if (r() < 0.5) fld.stamp(CONCH, x + n + 5, bedF(x + n + 8) - 4); else coralAt(fld, x + n + 10, bedF(x + n + 10), r);
      }
    },
  },

  // ----- Buccaneer Bay: Skull Lagoon, late in a golden afternoon
  skull: {
    sky: ['#2f8fb4', '#5cb8bc', '#a4dcc0', '#f0e4a8', '#ffd88a'],
    haze: '#f6e0a4',
    clouds: { tones: ['#fffaec', '#ffecc4', '#f6cfa0', '#d8a894'], n: 4, thick: 0.95 },
    turf: 'sand',
    stone: [PR.rock[5], PR.rock[3], PR.rock[1]],
    back(A) {
      const { sky, FS, VW } = A; const hz = this.haze; const H = FS - 11; const r = rng(41); const put = (x, y, c) => sky.set(x, y, C(c));
      // the low sun behind a bank of cloud, its light in wide rings
      const sx = Math.round(VW * 0.84);
      for (const [rad, k] of [[46, 0.18], [30, 0.26], [18, 0.4]]) for (let y = Math.max(0, H - 14 - rad); y < H; y += 1) for (let x = sx - rad; x <= sx + rad; x += 1) if (Math.hypot(x - sx, y - H + 14) < rad) sky.tint(x, y, C('#fff6d0'), k);
      orb(sky, sx, H - 14, 8, pal('#fffdf0', '#fff4c0', '#ffe48a'));
      for (let x = 20; x < sky.w; x += 120 + Math.floor(r() * 90)) { const w = 50 + Math.floor(r() * 40); const h = Math.min(Math.round(w * 0.3), 24); sky.stamp(cloudPic(w, h, seedOf(r), fade(pal('#fff6dc', '#ffe0b0', '#f2bc98', '#cf9c98'), C(hz), 0.25), 0.45), x, H - h + 1); }
      // jungle islands one behind another, and Skull Rock on the biggest
      const isle = pal(...PR.leaf); const row = (seed, amp, k, thr) => { const cols = fade([isle[5], isle[4], isle[3], isle[2]], C(hz), k); ridge(sky, H + 2, (x) => { const v = vnoise(x, 0, 74, seed); return v < thr ? 0 : amp * Math.min(1, (v - thr) / 0.14) * (0.5 + v * 0.7) + 2 * Math.abs(Math.sin(x * 0.4 + 4 * vnoise(x, 9, 11, seed))); }, (x, y, q) => (q === 0 ? cols[0] : vnoise(x, y * 2, 5, seed + 1) + (q < 4 ? 0.2 : 0) > 0.6 ? cols[1] : vnoise(x, y * 2, 5, seed + 1) < 0.34 ? cols[3] : cols[2])); };
      row(17, 20, 0.62, 0.42); row(23, 13, 0.44, 0.52);
      const R = Math.min(27, (FS - 24) / 2.5);
      for (let cx = Math.round(VW * 0.63); cx < sky.w + R; cx += Math.round(VW * 1.5)) {
        ridge(sky, H + 3, (x) => 11 * Math.max(0, 1 - ((x - cx) / (R * 2.3)) ** 2) ** 0.6 + 1.6 * Math.abs(Math.sin(x * 0.42)), (x, y, k) => { const n = vnoise(x, y * 1.6, 4, 27) + (k < 3 ? 0.2 : 0); return mixc(isle[n > 0.62 ? 5 : n < 0.36 ? 2 : 3], hz, 0.26); }, cx - R * 2.3, cx + R * 2.3);
        skullRock(put, cx, H + 1, R, { haze: hz, t: 0.2, lamps: true });
        for (const [dx, lean] of [[-1.55, -0.2], [-1.2, 0.18], [1.35, 0.22], [1.75, -0.1]]) sky.stamp(palmTree(17, 19, 70 + Math.round(dx * 9), { leaf: fade(PALM, C(hz), 0.22), trunk: fade(pal('#a88a6a', '#806448'), C(hz), 0.2) }, lean), cx + dx * R - 8, H - 21);
      }
      // the sea, gold where the sun lies on it
      const band = pal('#5cb8b4', '#48aeb0', '#3aa8ac', '#42b4aa');
      for (let y = H + 2; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) { let c = dith(band, ((y - H - 2) / 9) * 3, x, y); const k = h2(x >> 2, y, 6); const sun = Math.abs(x - sx) < 10 + (y - H) * 1.6; if (k < (sun ? 0.55 : 0.06)) c = C('#fff0b8'); else if (k > 0.92) c = lit(c, 0.18); sky.set(x, y, c); }
    },
    far(A) {
      // the lagoon's own shore: gold sand, jungle, the town of upturned ships, and the ship at anchor
      const { fld, FS, BX, FW, VW, r } = A; const S = pal(...PR.sand); const put = (x, y, c) => fld.set(x, y, C(c)); const G = pal(...PR.leaf);
      const ships = []; A.along(0.2, (x) => ships.push(x));
      const L = Math.min(68, Math.round((FS - 18) / 1.06)); const nearShip = (x, pad) => ships.some((q) => x > q - pad && x < q + L * 1.15 + pad);
      // (open water round each ship, and between the islands, so what lies behind shows)
      for (let x = BX + VW * 0.02; x < FW; x += VW * (0.3 + r() * 0.14)) {
        const wide = Math.round(62 + r() * 34); const X = Math.round(x); if (nearShip(X + wide / 2, wide / 2 - 4)) continue;
        for (let i = -8; i < wide + 8; i += 1) { const h = 2 + Math.round(2.6 * Math.sin((Math.PI * (i + 8)) / (wide + 16)) + 0.8 * vnoise(X + i, 0, 7, 3)); for (let k = 0; k < h; k += 1) fld.set(X + i, FS - 1 - k, k === h - 1 ? S[6] : k > h - 3 ? S[5] : k === 0 ? S[2] : S[4]); }
        // the wood behind
        ridge(fld, FS - 4, (i) => { const u = (i - X) / wide; return 15 * Math.max(0, Math.sin(Math.PI * clamp(u, 0, 1))) ** 0.5 * (0.7 + 0.5 * vnoise(i, 0, 12, 14)) + 2 * Math.abs(Math.sin(i * 0.4)); }, (i, y, k) => { const n = vnoise(i, y * 1.6, 4, 15) + (k < 4 ? 0.22 : -0.04); return k === 0 ? G[5] : n > 0.64 ? G[4] : n < 0.34 ? G[1] : G[2 + (n > 0.5 ? 1 : 0)]; }, X + 1, X + wide - 1);
        for (const f of [0.02, 0.2, 0.84]) { const h = 25 + Math.floor(r() * 9); fld.stamp(palmTree(24, h, seedOf(r), { leaf: PALM, trunk: pal('#c8a070', '#86583e') }, f < 0.1 ? -0.2 : 0.14 + r() * 0.1), X + Math.round(wide * f) - 9, FS - 3 - h); }
        shipHouse(put, X + Math.round(wide * 0.52), FS - 3, 34); // home, sweet home
        for (const [dx, c] of [[0.8, 0], [0.86, 1]]) { const bx = X + Math.round(wide * dx); for (let j = 0; j < 6; j += 1) for (let i = 0; i < 5; i += 1) fld.set(bx + i, FS - 4 - j, C(j === 1 || j === 4 ? PR.iron[2] : i < 2 ? PR.tar[6] : i > 3 ? PR.tar[3] : PR.tar[4 + c % 2])); }
      }
      for (const x of ships) { pirateShip(put, x, FS, L); for (let i = -4; i < L + 5; i += 1) if (h2(i, x, 4) < 0.7) fld.set(x + i, FS - 1, C('#f0fff0')); }
    },
    frame(A) {
      // the bow of an old ship run up on the sand: planks, a hawse hole with its anchor, gold
      // scrollwork, a lantern on the bowsprit and a parrot who lives there
      const { fld, top, edge: e } = A; const T = pal(...PR.tar); const G = pal(...PR.gold); const h = Math.min(58, top - 26); const dk = top - h;
      const stem = (k) => 25 + 24 * (k / h) ** 1.5; // the bow's edge, k rows up
      for (let k = -2; k <= h; k += 1) for (let x = 0; x <= stem(Math.max(0, k)); x += 1) {
        const y = top - k; const q = stem(Math.max(0, k)) - x; const sheer = (k + x * 0.12); const pl = Math.floor(sheer / 6); const f = sheer / 6 - pl;
        let v = 3.6 - (x / 50) * 0.8 - (k < 10 ? 1 : 0) + (h2(pl, Math.floor((x + pl * 13) / 23), 21) - 0.5) * 0.9 + (vnoise(x * 0.35, y * 1.7, 4, 22) - 0.5) * 1.3; if (q < 9) v -= 0.9;
        let c = dith(T, clamp(v, 0, 7), x, y);
        if (f < 0.17) c = T[1]; else if (f > 0.84) c = lit(c, 0.12);
        if ((x + pl * 13) % 23 === 0 && f > 0.17) c = T[1]; if (((x + pl * 13) % 23 === 2 || (x + pl * 13) % 23 === 21) && f > 0.4 && f < 0.6) c = T[0]; // butts and nails
        if (q < 4) c = q < 1 ? T[2] : q < 2.4 ? T[6] : T[4]; // the stem post
        if (k > h - 3) c = k > h - 1 ? G[4] : G[2]; else if (k === h - 3) c = T[0];
        const wale = h * 0.62 + (x / 50) ** 2 * 5; if (Math.abs(k - wale) < 1.6) c = k > wale ? G[3] : G[1]; else if (k < wale - 1.6 && k > wale - 3) c = T[1];
        if (k < 7 && vnoise(x, y, 5, 24) > 0.42) c = dith(pal(PR.leaf[4], PR.leaf[3], PR.leaf[2]), k / 3, x, y);
        fld.set(e + x, y, c);
      }
      // scrollwork under the rail, a porthole with a light in it
      for (let t = 0; t < 30; t += 0.25) { const x = 11 + t; const y = dk + 8 + Math.round(2.4 * Math.sin(t * 0.62)); fld.set(e + x, y, G[t % 10 < 5 ? 3 : 2]); fld.set(e + x, y + 1, G[0]); }
      for (let j = -5; j <= 5; j += 1) for (let i = -5; i <= 5; i += 1) { const d = Math.hypot(i, j); if (d > 5.3) continue; fld.set(e + 13 + i, top - Math.round(h * 0.36) + j, d > 3.6 ? (i + j < 0 ? G[4] : G[1]) : i === 0 || j === 0 ? G[1] : i + j < 0 ? C(PR.lit[2]) : C(PR.lit[1])); }
      // the bowsprit with its ropes; the lantern, the flag, the parrot
      const bx = e + 38; const by = dk + 2; for (let i = 0; i < 48; i += 1) { const y = by - Math.round(i * 0.42); const w = 5 - Math.floor(i / 16); for (let k = 0; k < w; k += 1) fld.set(bx + i, y + k, k === 0 ? T[6] : k === w - 1 ? T[1] : T[4]); if (i % 15 === 12) for (let k = -1; k <= w; k += 1) { fld.set(bx + i, y + k, C(PR.sand[5])); fld.set(bx + i + 1, y + k, C(PR.sand[2])); } }
      fld.line(bx + 45, by - 17, e + 6, dk - 24, C(PR.tar[3])); fld.line(bx + 30, by - 8, e + 33, top - Math.round(h * 0.45), C(PR.tar[2]));
      for (let k = 0; k < 26; k += 1) { fld.set(e + 5, dk - k, T[5]); fld.set(e + 6, dk - k, T[2]); } jollyRoger((x, y, c) => fld.set(x, y, C(c)), e + 7, dk - 25, 21, 13);
      const lx = bx + 41; const ly = by - 11; for (let k = 0; k < 5; k += 1) fld.set(lx, ly + k, C(PR.iron[2])); glow(fld, lx, ly + 9, 12, C(PR.lit[1]), 0.4);
      for (let j = 0; j < 9; j += 1) for (let i = -3; i <= 3; i += 1) { if ((j === 0 || j === 8) && Math.abs(i) > 2) continue; fld.set(lx + i, ly + 5 + j, j === 0 || j === 8 ? G[2] : Math.abs(i) === 3 ? G[1] : i === 0 && j > 2 && j < 7 ? C('#fffaec') : i < 1 ? C(PR.lit[2]) : C(PR.lit[1])); }
      (A.live.glints ||= []).push([lx, ly + 9]);
      fld.stamp(PARROT, bx + 15, by - 19);
      // sea grape leaves where the hull went into the sand
      const lf = pal(PR.leaf[6], PR.leaf[4], PR.leaf[2], PR.leaf[1]); for (const [cx, cy, R] of [[27, 4, 5], [34, 2, 4], [21, 2, 4], [31, 8, 3]]) for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) { const d = Math.hypot(i, j); if (d > R + 0.3) continue; fld.set(e + cx + i, top - cy + j, d > R - 0.7 ? lf[3] : i + j < -1 ? lf[0] : i + j > 3 ? lf[2] : lf[1]); }
    },
    props(A) {
      const { fld, top, at } = A; const r = rng(9);
      fld.stamp(CRAB, at(0.88), top - 4); fld.stamp(CONCH, at(0.66), top - 4);
      for (const [f, dy] of [[0.55, 3], [0.6, 3], [0.575, 5]]) fld.stamp(COIN, at(f), top - dy);
      const sp = pal(PR.leaf[6], PR.leaf[4], PR.leaf[2]); for (const f of [0.5, 0.78]) for (let i = -3; i <= 3; i += 1) { const h = 3 + Math.floor(r() * 5) - Math.abs(i); for (let k = 0; k < h; k += 1) fld.set(at(f) + i + (k > 3 ? Math.sign(i) : 0), top - 1 - k, sp[(i + 3 + (k > h - 2 ? 0 : 1)) % 3]); }
    },
    earth() {
      // sand laid down by a thousand tides, darker and wetter below, with lost things in it
      const S = pal(PR.sand[5], PR.sand[4], PR.sand[3], PR.sand[2], PR.sand[1], PR.sand[0]); const G = pal(...PR.gold); const B = pal(...PR.bone); const T = pal(...PR.tar);
      return (x, y, d0) => {
        const d = d0 + 9 * (vnoise(x, 0, 60, 51) - 0.5) + 2.5 * (vnoise(x, y, 10, 52) - 0.5);
        const v = clamp(d / 30, 0, 4.2); let c = dith(S, v, x, y);
        const lay = d % 13; if (lay < 1.6) c = S[Math.min(5, Math.floor(v) + 1)]; else if (lay < 3) c = lit(c, 0.1);
        // each in its own cell: a doubloon, a bone, a plank's end, a shell
        const CS = 27; const gy = Math.floor(y / CS); const sx = Math.floor(h2(gy, 7, 60) * CS); const gx = Math.floor((x + sx) / CS); const k = h2(gx, gy, 61);
        if (d > 14 && k < 0.5) {
          const px = x + sx - gx * CS - 8 - Math.floor(h2(gx, gy, 63) * 11); const py = y - gy * CS - 7 - Math.floor(h2(gx, gy, 64) * 12); const q = Math.hypot(px, py);
          if (k < 0.2) { if (q < 3.6) return q > 2.6 ? (px + py < 0 ? G[4] : G[0]) : px + py < -1 ? G[4] : px === 1 ? G[1] : G[3]; }
          else if (k < 0.32) { const a = Math.round(px * 0.4); if (Math.abs(px) < 6 && Math.abs(py - a) < 1.6) return py - a < 0 ? B[4] : B[2]; if (Math.abs(Math.abs(px) - 6) < 1.8 && Math.abs(Math.abs(py - a) - 1.6) < 1.5) return py < a ? B[4] : B[1]; }
          else if (k < 0.42) { const a = Math.round(px * -0.25); if (Math.abs(px) < 8 && Math.abs(py - a) < 3) return py - a < -1.5 ? T[6] : py - a > 1.5 ? T[2] : Math.abs(px) === 6 && py === a ? T[0] : T[4]; }
          else if (q < 3 && py < 2) return Math.floor(Math.atan2(py - 2, px) * 3 + 20) % 2 ? B[4] : C(PR.red[4]);
        }
        const g = h2(x, y, 53); return g < 0.03 ? lit(c, -0.16) : g > 0.975 ? lit(c, 0.2) : c;
      };
    },
    secret(A, cx, cy) {
      // a skeleton pirate, sound asleep on the treasure everyone else is looking for
      const { fld } = A; hollow(fld, cx, cy, 20, 11, C(PR.tar[1]), C(PR.tar[3])); glow(fld, cx + 14, cy - 2, 13, C(PR.lit[0]), 0.55);
      fld.stamp(CANDLE, cx + 12, cy - 1); fld.stamp(NAPPER, cx - 17, cy - 7);
      const z = C(PR.bone[3]); for (const [x, y, n] of [[-5, -9, 4], [0, -13, 5]]) for (let i = 0; i < n; i += 1) { fld.set(cx + x + i, cy + y, z); fld.set(cx + x + i, cy + y + n - 1, z); fld.set(cx + x + n - 1 - i, cy + y + i, z); }
      (A.live.glints ||= []).push([cx + 14, cy]);
    },
    bed(A) {
      sandBed(A, [PR.sand[6], PR.sand[2]]);
      const { fld, BX, FW, bedF, g, Z } = A; const r = rng(33); const gr = pal(PR.leaf[5], PR.leaf[3], PR.leaf[2]); const end = Math.min(FW, (g.deepX - 8) * Z); let n = 0;
      for (let x = BX + 34 + Math.floor(r() * 14); x < end; x += 50 + Math.floor(r() * 44), n += 1) {
        const mid = bedF(x + 8);
        if (n % 4 === 1) fld.stamp(CANNON, x, mid - 7); else if (n % 4 === 3) fld.stamp(BIGANCHOR, x, mid - 11); else coralAt(fld, x + 6, bedF(x + 6), r);
        for (let i = 0; i < 4; i += 1) { const cx = x + 20 + Math.floor(r() * 18); fld.stamp(COIN, cx, bedF(cx + 2) - (r() < 0.5 ? 2 : 1)); }
        for (let i = 0; i < 14; i += 2) { const X = x - 16 + i; const h = 3 + Math.floor(r() * 7); for (let k = 0; k < h; k += 1) fld.set(X + (k > 3 ? 1 : 0), bedF(X) - k, k === h - 1 ? gr[0] : gr[1 + ((i >> 1) % 2)]); }
      }
    },
  },

  // ----- Coral Reef
  sea: {
    sky: ['#2a7edc', '#48a0f0', '#78c2ff', '#aedcff', '#e0f2ff'],
    haze: '#d4ecff',
    clouds: { tones: ['#ffffff', '#f1f8ff', '#d5e6f8', '#b4cdea'], n: 4 },
    turf: 'sand',
    stone: ['#fff8e8', '#e4d4b0', '#b09a70'],
    back(A) {
      const { sky, FS, VW } = A; const hz = C(this.haze);
      // great clouds standing on the horizon
      const tones = fade(pal('#ffffff', '#f1f8ff', '#d5e6f8', '#b4cdea'), hz, 0.35); const r = rng(12);
      for (let x = -30; x < sky.w; x += 90 + Math.floor(r() * 120)) { const w = 70 + Math.floor(r() * 70); const h = Math.round(w * (0.3 + r() * 0.12)); sky.stamp(cloudPic(w, h, seedOf(r), tones, 0.35), x, FS - 7 - h); }
      // an island with a lighthouse, a long way out
      for (let cx = Math.round(VW * 0.3); cx < sky.w; cx += Math.round(VW * 1.4)) {
        ridge(sky, FS - 6, (x) => 12 * Math.max(0, 1 - ((x - cx) / 34) ** 2) ** 0.7, (x, y, k) => (k === 0 ? C('#9ad08a') : k < 3 ? C('#6cb47a') : C('#4c9a70')), cx - 36, cx + 36);
        for (let k = 0; k < 16; k += 1) for (let i = 0; i < 4; i += 1) sky.set(cx + 6 + i, FS - 18 - k, k === 15 ? C('#ffe066') : Math.floor(k / 4) % 2 ? C('#e8503a') : i === 3 ? C('#d0d8e4') : WHITE);
        sky.rect(cx + 5, FS - 34, 6, 1, C('#4a5060')); sky.rect(cx + 7, FS - 36, 2, 2, C('#e8503a'));
        for (const dx of [-22, -12, 20]) sky.stamp(palmTree(14, 13, cx + dx, { leaf: fade(PALM, hz, 0.25), trunk: pal('#a88a6a', '#806448') }, 0.1), cx + dx, FS - 6 - 12 - Math.round(10 * Math.max(0, 1 - (dx / 34) ** 2) ** 0.7) + 2);
      }
      // the far sea: dark along the horizon, white caps here and there
      for (let y = FS - 7; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) {
        let c = y === FS - 7 ? C('#2458a8') : mixc('#2f6cc4', '#4a94e4', (y - (FS - 7)) / 7);
        if (h2(x >> 2, y, 6) < 0.05) c = C('#e8f4ff');
        sky.set(x, y, c);
      }
      A.drifters = [{ pic: SAILBOAT.canvas(), x: Math.round(VW * 0.75), y: FS - 12, v: -1.4 }];
    },
    far(A) {
      // open sea: only a few rocks stand out of it, with sea birds on them
      const { fld, FS, BX, FW, VW, r } = A; const tones = pal('#9aa4b8', '#6c7690', '#454c66');
      for (let x = BX + (VW - BX) * 0.42; x < FW; x += VW * (0.35 + r() * 0.4)) {
        const cx = Math.round(x); const big = 5 + Math.floor(r() * 5);
        stoneAt(fld, cx, FS - 2, big + 3, big, tones, cx); stoneAt(fld, cx + big + 3, FS - 1, 3.5, 3, tones, cx + 1); stoneAt(fld, cx - big - 4, FS - 1, 2.6, 2.2, tones, cx + 2);
        for (let dx = -big - 2; dx <= big + 2; dx += 1) if (h2(cx + dx, 1, 3) < 0.5) fld.set(cx + dx, FS - 1, C('#e8f4ff')); // foam at their feet
        fld.rect(cx - 1, FS - big - 4, 2, 2, WHITE); fld.set(cx + 1, FS - big - 4, C('#ffb020'));
      }
    },
    frame(A) {
      // two mooring posts with a rope between them, and a gull
      const { fld, top, edge: e } = A; const w = pal('#b08a62', '#8a6644', '#5e4430');
      const post = (x, h) => { for (let k = 0; k < h; k += 1) for (let i = 0; i < 6; i += 1) fld.set(x + i, top + 2 - k, k === h - 1 ? w[0] : i < 2 ? w[0] : i > 3 ? w[2] : (k % 7 === 3 ? w[2] : w[1])); fld.rect(x - 1, top - h + 5, 8, 2, C('#e8dcc0')); };
      post(e + 4, 40); post(e + 24, 28);
      for (let i = 0; i <= 14; i += 1) fld.set(e + 10 + i, top - 30 + Math.round(8 * Math.sin((Math.PI * i) / 14) + i * 0.5), C('#e8dcc0'));
      fld.stamp(GULL, e + 3, top - 43);
    },
    props(A) {
      const { fld, top, at } = A;
      fld.stamp(CRAB, at(0.62), top - 4); fld.stamp(SHELL, at(0.84), top - 2); fld.stamp(STARFISH, at(0.44), top - 3);
      for (const x of [at(0.36), at(0.74), at(0.9)]) for (let i = -2; i <= 2; i += 1) for (let k = 0; k < 5 - Math.abs(i) * 1.5; k += 1) fld.set(x + i + (k > 2 ? Math.sign(i) : 0), top - 1 - k, PALM[1 + Math.abs(i)]);
    },
    earth(A, L) {
      // old reef: pale stone full of holes, sand between
      const s = [lit(L[0], 0.1), L[0], L[1], L[2], lit(L[2], -0.2)];
      return (x, y, d0) => {
        const d = d0 + 8 * (vnoise(x, 0, 50, 51) - 0.5);
        if (d < 12 + bayer(x, y) * 3) return h2(x, y, 53) < 0.04 ? s[2] : s[1];
        const v = vnoise(x, y * 1.6, 30, 55); const th = bayer(x, y) * 0.08;
        let c = v > 0.58 + th ? s[2] : v < 0.36 + th ? lit(s[3], -0.08) : s[3];
        // holes the sea wore in it, each with a lit lower lip
        const cell = h2(Math.floor(x / 5), Math.floor(y / 4), 54);
        if (cell < 0.16) { const ix = ((x % 5) + 5) % 5; const iy = ((y % 4) + 4) % 4; if (ix > 0 && ix < 4 && iy > 0 && iy < 3) c = s[4]; else if (iy === 3 && ix > 0 && ix < 4) c = lit(c, 0.2); }
        return c;
      };
    },
    secret(A, cx, cy) {
      const { fld } = A;
      fld.stamp(ANCHOR, cx - 5, cy - 6);
      // a shell turned to stone, coiled
      const sx = cx + 14; const sy = cy + 16; const c = C('#fff4dc');
      for (let a = 0; a < 15; a += 0.12) { const rr = 0.55 * a; fld.set(Math.round(sx + Math.cos(a) * rr), Math.round(sy + Math.sin(a) * rr), c); }
    },
    bed(A) {
      sandBed(A, ['#fff6d8', '#c9a35d']);
      // coral: brains, branches and fans
      const { fld, BX, FW, bedF, g, Z } = A; const r = rng(17);
      for (let x = BX + 34 + Math.floor(r() * 30); x < Math.min(FW, (g.deepX - 8) * Z); x += 26 + Math.floor(r() * 50)) coralAt(fld, x, bedF(x), r);
    },
  },

  // ----- Goo Crater
  moon: {
    sky: ['#05071a', '#0a0e26', '#111638', '#191e48'],
    haze: '#2a2e60',
    turf: 'rock',
    beams: 0.5,
    stone: ['#c8cce4', '#8a8eb4', '#4a4d78'],
    back(A) {
      const { sky, FS, VW } = A;
      A.live.stars = starField(sky, FS - 6, Math.round((sky.w * FS) / 70), 5, pal('#ffffff', '#ffe9a8', '#c8b8ff', '#a8e0ff'));
      // the Earth
      for (let ex = Math.round(VW * 0.8); ex < sky.w; ex += Math.round(VW * 1.6)) {
        const ey = Math.round(FS * 0.3); const sea = pal('#c8ecff', '#74c0fc', '#3a8ae0', '#2458b0', '#162c64'); const land = pal('#c0f0a0', '#69db7c', '#2f9e44', '#1f6a40', '#143a34');
        glow(sky, ex, ey, 24, C('#1c2c6a'), 0.6);
        orb(sky, ex, ey, 15, sea, (x, y, c, v) => (vnoise(x, y * 1.3, 4, 3) > 0.7 ? mixc(WHITE, c, 0.25) : vnoise(x, y, 7, 4) > 0.55 ? dith(land, v, x, y) : null));
      }
      // crater rims far off, and the moon base under its domes
      peaks(sky, FS, { seed: 6, gap: [44, 90], hgt: [14, 34], slope: [0.45, 0.8], cols: { lit: C('#7a7fa8'), dark: C('#3c4070') } });
      for (let bx = Math.round(VW * 0.42); bx < sky.w; bx += Math.round(VW * 1.5)) {
        const dome = pal('#f0f2ff', '#b8c0e8', '#8088c0', '#565c98');
        const by = FS - 20; // it stands on a rise, clear of the crater's rim
        ridge(sky, FS, (x) => 20 * clamp(1.3 - Math.abs(x - bx) / 46, 0, 1) ** 0.6, (x, y, k) => (k === 0 ? C('#9ca0c8') : x < bx - 20 ? C('#7a7fa8') : x > bx + 26 ? C('#3c4070') : C('#565c98')), bx - 62, bx + 62);
        for (const [dx, rad] of [[0, 13], [22, 8], [-17, 6]]) { orb(sky, bx + dx, by, rad, dome, (x, y, c) => (y > by - 1 ? C('#565c98') : (x - bx - dx) % 5 === 0 || (y - by) % 5 === 0 ? mixc(c, '#565c98', 0.4) : null)); for (let i = -rad + 3; i < rad - 2; i += 4) sky.rect(bx + dx + i, by - 3, 2, 2, C('#ffe066')); }
        for (let k = 0; k < 22; k += 1) sky.set(bx + 34, by - k, C('#8088c0')); sky.set(bx + 34, by - 23, C('#ff5a5a')); A.live.beacon = [bx + 34, by - 23];
        sky.stamp(ROCKET, bx - 34, by - 11); sky.rect(bx - 36, by, 11, 2, C('#6a7098'));
      }
    },
    far(A) {
      // the crater's far rim: broken rock, with the goo's light on its foot
      const { fld, FS, BX, FW, r } = A; const tones = pal('#aeb2d0', '#7d82a8', '#4e5280');
      const hgt = (x) => 5 + 9 * Math.abs(vnoise(x, 0, 16, 3) - 0.5) * 2 + 4 * vnoise(x, 0, 60, 4);
      strip(A, hgt, (x, k, h) => { const rise = hgt(x + 2) - hgt(x - 2); let c = k === h - 1 ? tones[0] : rise > 0.6 ? tones[0] : rise < -0.6 ? tones[2] : tones[1]; if (h2(x, k, 5) < 0.08) c = tones[2]; if (!A.dry && k < 3 && bayer(x, k) < 0.7 - k * 0.2) c = mixc(c, '#69db7c', 0.55); return c; });
      for (let x = BX + 30; x < FW; x += 40 + Math.floor(r() * 80)) stoneAt(fld, x, FS - Math.round(hgt(x)) - 1, 3 + r() * 4, 2.5 + r() * 3, tones, x);
    },
    frame(A) {
      const { fld, top, edge: e } = A;
      // the base's flag, and a dish listening to the sky
      for (let k = 0; k < 52; k += 1) { fld.set(e + 8, top - k, C('#dfe4f8')); fld.set(e + 9, top - k, C('#8088c0')); }
      for (let j = 0; j < 11; j += 1) for (let i = 0; i < 17; i += 1) { const wave = Math.round(Math.sin(i * 0.5) * 1.2); const star = Math.abs(i - 8) + Math.abs(j - 5) < 4 && (i === 8 || j === 5 || Math.abs(i - 8) + Math.abs(j - 5) < 2); fld.set(e + 10 + i, top - 51 + j + wave, star ? C('#ffe066') : j < 2 ? C('#74c0fc') : i > 13 ? C('#2458b0') : C('#3a8ae0')); }
      fld.stamp(DISH, e + 26, top - 12);
      A.live.blink = [e + 37, top - 10];
    },
    props(A) {
      // little craters in the dust
      const { fld, BX, top, vis } = A; const r = rng(5);
      for (let x = vis + 10 + Math.floor(r() * 10); x < BX - 8; x += 14 + Math.floor(r() * 22)) { const w = 4 + Math.floor(r() * 5); fld.rect(x, top, w, 1, C('#5c5f8a')); fld.rect(x + 1, top + 1, w - 2, 1, C('#4a4d78')); fld.set(x - 1, top - 1, C('#c8cce4')); fld.set(x + w, top - 1, C('#c8cce4')); }
    },
    earth(A, L) {
      // grey dust over rock; and far down, what the moon is made of
      const { FH, top } = A; const s = [lit(L[0], 0.05), L[1], L[2], lit(L[2], -0.2), lit(L[2], -0.38)];
      const cheeseAt = Math.max(90, (FH - top) * 0.74);
      return (x, y, d0) => {
        const d = d0 + 10 * (vnoise(x, 0, 60, 51) - 0.5);
        if (d > cheeseAt + 3 * Math.sin(x * 0.2)) {
          if (d < cheeseAt + 3 * Math.sin(x * 0.2) + 2) return C('#fff3bf');
          const hole = vnoise(x, y, 9, 60) > 0.66 || vnoise(x + 40, y, 5, 61) > 0.78;
          return hole ? (vnoise(x, y - 2, 9, 60) > 0.66 ? C('#e09a10') : C('#c07c00')) : h2(x, y, 62) < 0.04 ? C('#ffe066') : C('#ffd43b');
        }
        const th = bayer(x, y) * 4;
        let c = d < 8 + th ? s[0] : d < 30 + th ? s[1] : d < 56 + th ? s[2] : s[3];
        const crack = Math.abs(vnoise(x * 1.2, y, 12, 56) - 0.5) < 0.02 && d > 30;
        if (crack) c = s[4];
        const hsh = h2(x, y, 53);
        if (hsh < 0.035) c = lit(c, -0.2); else if (hsh > 0.975) c = lit(c, 0.2);
        return c;
      };
    },
    secret(A, cx, cy) {
      // a moon mouse in its helmet, with a piece of what lies further down
      const { fld } = A;
      hollow(fld, cx, cy, 13, 9, C('#14163a'), C('#3c4070'));
      fld.stamp(MOONMOUSE, cx - 6, cy - 5);
      for (const [dx, dy] of [[-9, 6], [-7, 7], [9, 6]]) fld.set(cx + dx, cy + dy, C('#ffd43b'));
    },
  },

  // ----- Lava Lake
  volcano: {
    sky: ['#160a14', '#32141a', '#5e2416', '#96401a', '#d86a24', '#f89a3a'],
    haze: '#c85a20',
    clouds: { tones: ['#6a5a5e', '#4a3e44', '#32282e', '#d0682c'], n: 5, flat: 0.4 },
    turf: 'rock',
    beams: 0,
    stone: ['#6a5a56', '#3e3230', '#1e1618'],
    back(A) {
      const { sky, FS, VW } = A;
      peaks(sky, FS, { seed: 9, gap: [50, 100], hgt: [18, 40], slope: [0.7, 1.1], cols: { lit: C('#5a2c22'), dark: C('#30181a') } });
      for (let cx = Math.round(VW * 0.66); cx < sky.w; cx += Math.round(VW * 1.5)) {
        const H = Math.round(Math.min(FS * 0.72, 96)); const half = H * 1.25;
        // smoke climbing from the crater, leaning with the wind
        const sm = pal('#6a5a5e', '#4a3e44', '#32282e', '#a04a24'); const r = rng(3);
        for (let i = 0; i < 6; i += 1) { const w = 26 + i * 9; const h = Math.round(w * 0.45); sky.stamp(cloudPic(w, h, 40 + i, sm, 0.45), cx - w / 2 + 6 + i * 11 + Math.round(r() * 6), FS - H - 12 - i * 13 - h / 2); }
        glow(sky, cx, FS - H - 2, 30, C('#ff8a3a'), 0.75); glow(sky, cx, FS - H - 2, 14, C('#ffd43b'), 0.8);
        // the mountain: steeper toward the top, its mouth alight
        const hgt = (x) => { const d = Math.abs(x - cx) / half; return d >= 1 ? 0 : Math.min(H, H * (1 - d) ** 1.35 * 1.12) - (Math.abs(x - cx) < 9 ? 3 - Math.abs(x - cx) * 0.3 : 0); };
        ridge(sky, FS, hgt, (x, y, k) => { const sun = x < cx - 4 + (y - (FS - H)) * 0.12 + Math.sin(y * 0.3) * 2; let c = sun ? C('#4e3230') : C('#261a1e'); if (h2(Math.round(x + (sun ? 1 : -1) * (y - FS) * 0.6), 3, 5) < 0.14) c = sun ? C('#3a2628') : C('#1a1216'); if (k === 0 && Math.abs(x - cx) < 10) c = C('#ffd43b'); else if (k < 3 && Math.abs(x - cx) < 10) c = C('#ff6b1a'); return c; }, cx - half, cx + half);
        // lava running down its sides
        for (const [dx, dir] of [[-5, -1], [3, 1], [7, 1]]) { let x = cx + dx; for (let k = 2; k < H * 0.78; k += 1) { if (h2(k, dx, 7) < 0.55) x += dir * (h2(k, dx, 8) < 0.75 ? 1 : 0); const cool = k / (H * 0.78); if (bayer(x, k) < cool * 0.9 - 0.2) continue; sky.set(x, FS - H + k, cool < 0.4 ? C('#ffd43b') : C('#ff6b1a')); sky.set(x + 1, FS - H + k, cool < 0.6 ? C('#ff6b1a') : C('#c03a14')); } }
      }
      A.live.embers = true;
    },
    far(A) {
      // the far shore: columns of black rock, cracks glowing at their feet, dead trees
      const { fld, FS, BX, FW, r } = A;
      for (let x = BX - 4; x < FW;) {
        const w = 3 + Math.floor(r() * 3); const h = Math.round(5 + 15 * vnoise(x, 0, 50, 3) * (0.5 + r() * 0.8));
        for (let k = 0; k < h; k += 1) for (let i = 0; i < w; i += 1) { let c = k === h - 1 ? C('#5e4c4a') : i === 0 ? C('#463636') : i === w - 1 ? C('#1c1416') : C('#2e2224'); if (k < 3 && h2(x + i, k, 4) < 0.22) c = h2(x + i, k, 5) < 0.4 ? C('#ffd43b') : C('#ff6b1a'); fld.set(x + i, FS - 1 - k, c); }
        x += w;
      }
      for (let x = BX + 40 + Math.floor(r() * 40); x < FW; x += 90 + Math.floor(r() * 120)) fld.stamp(bareTree(20, 26, x, pal('#4a3634', '#1e1416'), { depth: 3 }), x, FS - 10 - 24);
      // a trickle of lava runs into the lake
      A.along(0.36, (x) => { for (let k = 0; k < 14; k += 1) { fld.set(x, FS - 1 - k, k % 3 ? C('#ff6b1a') : C('#ffd43b')); fld.set(x + 1, FS - 1 - k, C('#ff8a3a')); } });
    },
    frame(A) {
      const { fld, top } = A;
      const t = bareTree(96, 112, 14, pal('#5a4440', '#261a1c'), { depth: 5, trunk: 0.38, lean: 0.12 });
      // embers still glowing on its boughs
      for (let i = 0; i < 26; i += 1) { const x = Math.floor(h2(i, 1, 3) * t.w); const y = Math.floor(h2(i, 2, 3) * t.h * 0.7); if (t.on(x, y)) t.set(x, y, i % 3 ? C('#ff6b1a') : C('#ffd43b')); }
      fld.stamp(t, A.edge - 34, top - 110);
    },
    props(A) {
      // cracks in the rock, glowing
      const { fld, BX, top, vis } = A; const r = rng(4);
      for (let x = vis + 8 + Math.floor(r() * 12); x < BX - 6; x += 12 + Math.floor(r() * 20)) { let cx = x; for (let k = 0; k < 4 + Math.floor(r() * 7); k += 1) { fld.set(cx, top + k, k < 2 ? C('#ffd43b') : C('#ff6b1a')); if (r() < 0.4) cx += r() < 0.5 ? -1 : 1; } }
    },
    earth(A, L) {
      // black rock in layers, with veins of molten rock that widen further down
      const { FH, top } = A; const s = [L[0], L[1], L[2], lit(L[2], -0.3)]; const span = FH - top;
      return (x, y, d0) => {
        const d = d0 + 10 * (vnoise(x, 0, 60, 51) - 0.5);
        const th = bayer(x, y) * 4;
        let c = d < 8 + th ? s[0] : d < 34 + th ? s[1] : d < 70 + th * 2 ? s[2] : s[3];
        const hsh = h2(x, y, 53);
        if (hsh < 0.04) c = lit(c, -0.25); else if (hsh > 0.975) c = lit(c, 0.14);
        const v = Math.abs(vnoise(x, y * 1.5, 24, 57) - 0.5); const wide = 0.008 + 0.036 * clamp((d - 20) / span, 0, 1);
        if (d > 14 && v < wide) return v < wide * 0.4 ? C('#ffd43b') : C('#ff6b1a');
        if (d > 14 && v < wide * 2.2 && bayer(x, y) < 0.6) return mixc(c, '#a02c14', 0.55);
        return c;
      };
    },
    secret(A, cx, cy) {
      // a dragon's egg, kept warm
      const { fld } = A;
      hollow(fld, cx, cy, 13, 9, C('#3a1418'), C('#ff6b1a'));
      for (let dx = -10; dx <= 10; dx += 1) if (h2(dx, 3, 8) < 0.5) fld.set(cx + dx, cy + 6, C('#ffd43b'));
      fld.stamp(EGG, cx - 4, cy - 5);
    },
    bed(A) {
      // cracks glowing in the bed
      const { fld, BX, FW, bedF } = A; const r = rng(6);
      for (let x = BX + 20; x < FW - 4; x += 16 + Math.floor(r() * 40)) { let cx = x; for (let k = 1; k < 5 + Math.floor(r() * 6); k += 1) { fld.set(cx, bedF(cx) + k, k < 3 ? C('#ffd43b') : C('#ff6b1a')); if (r() < 0.5) cx += r() < 0.5 ? -1 : 1; } }
    },
  },

  // ----- Jungle River
  jungle: {
    sky: ['#7fd4a8', '#a6ecb8', '#cdf6d6', '#eafcec'],
    haze: '#dcf6e2',
    clouds: { tones: ['#ffffff', '#f4fcf6', '#e0f4e6', '#c8e8d2'], n: 3, flat: 0.3, thick: 0.6, wide: 1.4, speed: 0.6 },
    flowers: ['#ff6b6b', '#f783ac', '#ffd43b'],
    moss: '#3f8a2a',
    back(A) {
      const { sky, FS } = A; const hz = C(this.haze); const base = pal('#8cd470', '#4cb054', '#2f8e48', '#1f703e');
      woodedHills(sky, FS, { amp: Math.min(FS * 0.8, 84), low: 0.55, scale: 100, seed: 2, cols: fade(base, hz, 0.72), bump: 4 });
      woodedHills(sky, FS, { amp: Math.min(FS * 0.6, 62), low: 0.5, scale: 64, seed: 5, cols: fade(base, hz, 0.46), bump: 4 });
      woodedHills(sky, FS, { amp: Math.min(FS * 0.42, 44), low: 0.5, scale: 40, seed: 8, cols: fade(base, hz, 0.2), bump: 3 });
    },
    far(A) {
      const { fld, FS, BX, FW, r } = A;
      const back = { leaf: fade(JUNGLE, '#14504a', 0.3), trunk: pal('#5a4630', '#3a2c20') }; const front = { leaf: JUNGLE, trunk: pal('#7a5a3a', '#4a3424') };
      const vine = (x, y, len, seed) => { for (let k = 0; k < len; k += 1) { const vx = x + Math.round(Math.sin(k * 0.3 + seed) * 1.2); fld.set(vx, y + k, C('#2f7a2a')); if (k % 4 === 2) fld.set(vx + (k % 8 === 2 ? 1 : -1), y + k, JUNGLE[1]); } };
      // tall trees with their crowns high up, creepers hanging from them
      for (let x = BX - 16; x < FW + 10;) { const w = 24 + Math.floor(r() * 14); const h = 44 + Math.floor(r() * 22); fld.stamp(crownTree(w, h, seedOf(r), back, { crown: 0.5, trunk: 0.09 }), x, FS - 3 - h); if (r() < 0.7) vine(x + 4 + Math.floor(r() * (w - 8)), FS - 3 - h + Math.round(h * 0.42), 8 + Math.floor(r() * 16), x); x += Math.round(w * (0.5 + r() * 0.35)); }
      // a bluff of grey rock, jungle on its top and its ledges, where a waterfall pours into the river
      A.along(0.7, (x, rr) => {
        const H = Math.round(Math.min(FS - 20, 56)); const half = 36; const rock = pal('#c8d4b4', '#9cb094', '#6e8672', '#4a6250', '#32463c');
        const hgt = (i) => { const a = Math.abs(i + 3) / half; const step = a < 0.56 ? 1 : a < 0.76 ? 0.72 : a < 0.92 ? 0.42 : a <= 1.06 ? 0.16 : 0; return step ? Math.round(H * step + 2.4 * vnoise(x + i, 0, 7, 3)) : 0; };
        for (let i = -half - 5; i <= half; i += 1) {
          const h = hgt(i); const face = i < -half * 0.34 ? 1 : i > half * 0.3 ? 3 : 2; // lit from the left
          for (let k = 0; k < h; k += 1) {
            const bed = (k + Math.round(3 * vnoise(x + i, 0, 16, 4))) % 9;
            let c = rock[face];
            if (bed === 0) c = rock[face + 1]; else if (bed === 8) c = rock[face - 1]; else if (h2((x + i) >> 1, k >> 2, 5) < 0.16) c = rock[face + 1];
            if (hgt(i + 1) < h - 4 && k >= hgt(i + 1)) c = rock[4]; else if (hgt(i - 1) < h - 4 && k >= hgt(i - 1)) c = rock[0]; // a step's own edge
            if (k === h - 1) c = rock[0];
            fld.set(x + i, FS - 1 - k, c);
          }
        }
        // the water: a cleft at the top, then a white ribbon that widens as it falls
        for (let k = 0; k < H - 2; k += 1) { const w = k > H - 12 ? 2 : 3; fld.set(x - w - 1, FS - 1 - k, rock[4]); for (let i = -w; i <= w; i += 1) fld.set(x + i, FS - 1 - k, h2(i, k, 6) < 0.25 ? C('#bfe8f0') : WHITE); }
        glow(fld, x, FS - 2, 16, WHITE, 0.95, 0.5);
        (A.live.falls ||= []).push([x - 3, FS - H + 3, 7, H - 5]);
        // what grows on it: bushes along the top and on each ledge, creepers down the face
        const bush = (bx, w, h) => fld.stamp(crownTree(w, h, seedOf(rr), front, { crown: 1, trunk: 0 }), x + bx, FS - hgt(bx + Math.round(w / 2)) - h + 2);
        bush(-24, 22, 13); bush(4, 20, 12); bush(-13, 11, 8); bush(-36, 13, 9); bush(-42, 10, 7); bush(22, 12, 9); bush(31, 9, 6);
        for (const vx of [-17, -9, 9, 15]) vine(x + vx, FS - hgt(vx) + 1, 8 + Math.floor(rr() * 14), vx);
      });
      // the bank: dark mud
      strip(A, () => 3, (x, k) => (k === 2 ? C('#6e5a3a') : k === 0 ? C('#2a2018') : C('#4a3828')));
      // the undergrowth: palms, big bushes with flowers on them
      for (let x = BX + 4 + Math.floor(r() * 10); x < FW + 10;) {
        const kind = r();
        if (kind < 0.3) { const h = 30 + Math.floor(r() * 14); const lean = (r() - 0.5) * 0.4; fld.stamp(palmTree(30, h, seedOf(r), { leaf: JUNGLE, trunk: pal('#8a6a4a', '#5a4430') }, lean), x - 8, FS - 2 - h); x += 12 + Math.floor(r() * 14); }
        else if (kind < 0.55) { const w = 22 + Math.floor(r() * 10); const h = 32 + Math.floor(r() * 12); fld.stamp(crownTree(w, h, seedOf(r), front, { crown: 0.55, trunk: 0.1 }), x, FS - 2 - h); x += w - 4 + Math.floor(r() * 12); }
        else { const w = 14 + Math.floor(r() * 12); const h = 9 + Math.floor(r() * 6); const b = crownTree(w, h, seedOf(r), front, { crown: 1, trunk: 0 }); const fc = C(['#ff6b6b', '#f783ac', '#ffd43b', '#ffffff'][Math.floor(r() * 4)]); for (let i = 0; i < 3; i += 1) { const fx = 2 + Math.floor(r() * (w - 4)); const fy = 1 + Math.floor(r() * (h - 3)); if (b.on(fx, fy)) { b.set(fx, fy, fc); b.set(fx + 1, fy, fc); } } fld.stamp(b, x, FS - 2 - h); x += w - 3 + Math.floor(r() * 10); }
      }
      // roots arching down into the water
      if (!A.dry) for (let x = BX + 12 + Math.floor(r() * 20); x < FW; x += 28 + Math.floor(r() * 50)) for (const dir of [-1, 1]) for (let k = 0; k < 7; k += 1) fld.set(x + dir * Math.round(Math.sqrt(k) * 2.2), FS - 7 + k, C('#3a2c20'));
    },
    frame(A) {
      const { fld, top, edge: e } = A; const bark = pal('#8a6a48', '#6a4e34', '#42301f');
      // a giant's trunk at the picture's edge, leaves over the top, creepers hanging down
      trunk(fld, e + 4, 0, top + 1, 22, 30, bark, 6);
      fld.stamp(crownTree(120, 46, 31, { leaf: JUNGLE, trunk: bark }, { crown: 1, trunk: 0, lobes: 18 }), e - 30, -22);
      const r = rng(9);
      for (let i = 0; i < 6; i += 1) {
        const x0 = e + 22 + i * 13 + Math.floor(r() * 6); const len = 22 + Math.floor(r() * Math.min(60, top - 40));
        for (let k = 0; k < len; k += 1) { const vx = x0 + Math.round(Math.sin(k * 0.12 + i) * 2.5); fld.set(vx, 8 + k, C('#2f7a2a')); if (k % 5 === 3) { const s = k % 10 === 3 ? 1 : -1; fld.set(vx + s, 8 + k, JUNGLE[1]); fld.set(vx + s * 2, 8 + k + 1, JUNGLE[2]); } }
      }
      // a toucan on a bough
      const by = Math.max(30, top - 58);
      for (let i = 0; i < 22; i += 1) { fld.set(e + 14 + i, by - Math.round(i * 0.15), bark[1]); fld.set(e + 14 + i, by + 1 - Math.round(i * 0.15), bark[2]); }
      fld.stamp(TOUCAN, e + 22, by - 11);
    },
    earth(A, L) {
      // dark, rich earth, full of roots
      const s = [lit(L[2], -0.4), lit(L[2], -0.12), L[2], lit(L[2], -0.26), lit(L[2], -0.4)];
      return (x, y, d0) => {
        const d = d0 + 10 * (vnoise(x, 0, 60, 51) - 0.5) + 3 * (vnoise(x, y, 9, 52) - 0.5);
        const th = bayer(x, y) * 4;
        let c = d < 12 + th ? s[0] : d < 40 + th ? s[1] : d < 46 + th ? s[2] : d < 96 + th * 2 ? s[3] : s[4];
        // roots: pale threads wandering down
        if (d > 4 && d < 70 && Math.abs(vnoise(x * 1.6, y * 0.45, 7, 58) - 0.5) < 0.022) c = lit(L[2], 0.22);
        const hsh = h2(x, y, 53);
        if (hsh < 0.035) c = lit(c, -0.2); else if (hsh > 0.98) c = lit(c, 0.16);
        return c;
      };
    },
    secret(A, cx, cy) {
      // a golden idol in what is left of a shrine
      const { fld } = A; const st = pal('#a8b098', '#7e8874', '#566050');
      for (let dy = -12; dy <= 10; dy += 1) for (let dx = -13; dx <= 13; dx += 1) { const edge = Math.abs(dx) > 9 || dy < -8 || dy > 7; if (!edge) { fld.set(cx + dx, cy + dy, C('#2a2a22')); continue; } if (h2(dx >> 1, dy >> 1, 4) < 0.14) continue; fld.set(cx + dx, cy + dy, (dx + (Math.floor((dy + 20) / 4) % 2) * 3) % 6 === 0 || (dy + 20) % 4 === 0 ? st[2] : h2(dx >> 2, dy >> 2, 5) < 0.4 ? st[0] : st[1]); }
      fld.stamp(IDOL, cx - 4, cy - 4);
    },
  },

  // ----- Fjord Harbor
  fjord: {
    sky: ['#7fa8c8', '#a8c8dc', '#cfe2ee', '#ecf5fa'],
    wintersky: ['#0c1634', '#18285a', '#34447c', '#6a5c94', '#c88a98', '#f0b890'],
    haze: '#dfeaf2',
    clouds: { tones: ['#ffffff', '#eef4f8', '#d4e0ea', '#b4c4d4'], n: 3 },
    winterclouds: { tones: ['#8a84b0', '#6a6498', '#4c4a80', '#d89aa0'], n: 2, flat: 0.3, thick: 0.6 },
    flowers: ['#ffffff', '#e8d8ff'],
    stone: ['#d0d6de', '#9ca4b0', '#5c6470'],
    back(A) {
      const { sky, FS, snowy } = A; const hz = C(snowy ? '#b08aa0' : this.haze);
      if (snowy) A.live.stars = starField(sky, Math.round(FS * 0.6), Math.round((sky.w * FS) / 260), 5, pal('#ffffff', '#e8f0ff'));
      if (snowy) A.live.aurora = true;
      const cols = (k) => { const c = { lit: mixc(snowy ? '#8a94b8' : '#a4b0c0', hz, k), dark: mixc(snowy ? '#3c4670' : '#5c6a80', hz, k), snow: mixc(snowy ? '#e8ecff' : '#ffffff', hz, k * 0.6), snowDark: mixc(snowy ? '#8e98c8' : '#c0cee0', hz, k) }; return c; };
      peaks(sky, FS, { seed: 3, gap: [70, 130], hgt: [Math.min(FS * 0.6, 56), Math.min(FS * 0.86, 92)], slope: [0.8, 1.2], cols: cols(0.42), snow: snowy ? 0.8 : 0.42, haze: [hz, 0.85], hazeH: 22 });
      peaks(sky, FS, { seed: 8, gap: [60, 110], hgt: [Math.min(FS * 0.36, 34), Math.min(FS * 0.6, 60)], slope: [0.9, 1.4], cols: cols(0.12), snow: snowy ? 0.7 : 0.26, haze: [hz, 0.6], hazeH: 12 });
    },
    far(A) {
      const { fld, FS, BX, FW, r, snowy } = A; const P = { leaf: SPRUCE, trunk: pal('#5a4634', '#3a2c22') }; const Pb = { leaf: fade(SPRUCE, '#1c2c44', 0.3), trunk: P.trunk };
      const rock = snowy ? pal('#ffffff', '#c4d0e0', '#8e9cb0', '#5c6a80') : pal('#c4ccd4', '#98a2ae', '#6c7682', '#3e4a4c');
      const hgt = (x) => 4 + 4 * vnoise(x, 0, 22, 3) + 2 * vnoise(x, 0, 6, 4);
      // spruce standing thick up the slope behind the shore
      for (let x = BX - 12; x < FW + 6;) { const w = 10 + Math.floor(r() * 5); const h = 22 + Math.floor(r() * 16); fld.stamp(pineTree(w, h, seedOf(r), Pb, { snow: snowy }), x, FS - 9 - h + Math.floor(r() * 4)); x += 4 + Math.floor(r() * 5); }
      for (let x = BX - 6; x < FW + 6;) { const w = 9 + Math.floor(r() * 5); const h = 16 + Math.floor(r() * 12); fld.stamp(pineTree(w, h, seedOf(r), P, { snow: snowy }), x, FS - 4 - h); x += 6 + Math.floor(r() * 12); }
      // the shore: grey rock, dark weed along the water
      strip(A, hgt, (x, k, h) => (k === h - 1 ? rock[0] : k < 2 ? (!A.dry && bayer(x, k) < 0.6 ? C('#2a3a34') : rock[3]) : h2(x >> 1, k, 3) < 0.3 ? rock[2] : rock[1]));
      // a red boathouse on its posts, and racks of fish drying
      A.along(0.52, (x) => { fld.stamp(BOATHOUSE(snowy), x, FS - 14); });
      A.along(0.2, (x) => { fld.stamp(RACK, x, FS - 4 - 14); });
    },
    frame(A) {
      const { fld, top, snowy, edge: e } = A;
      fld.stamp(pineTree(54, 122, 12, { leaf: SPRUCE, trunk: pal('#6a5440', '#3e3026') }, { tiers: 9, snow: snowy }), e - 20, top - 120);
    },
    earth(A, L) {
      // thin soil over grey rock, split by frost
      const s = [C('#3e3a30'), lit(L[2], 0.12), L[2], lit(L[2], -0.16), lit(L[2], -0.32)];
      return (x, y, d0) => {
        const d = d0 + 8 * (vnoise(x, 0, 50, 51) - 0.5);
        if (d < 6 + bayer(x, y) * 3) return s[0];
        const v = vnoise(x * 0.7, y, 26, 55); let c = v > 0.62 ? s[1] : v < 0.36 ? s[3] : s[2];
        if (d > 90) c = lit(c, -0.12);
        if (Math.abs(vnoise(x, y * 0.6, 34, 56) - 0.5) < 0.009 || (Math.abs(vnoise(x * 0.5, y, 30, 57) - 0.5) < 0.008 && vnoise(x, y, 40, 58) > 0.45)) return s[4];
        const hsh = h2(x, y, 53);
        if (hsh < 0.05) c = lit(c, -0.12); else if (hsh > 0.96) c = lit(c, 0.14);
        return c;
      };
    },
    stones: 0.4,
    secret(A, cx, cy) {
      // what a Viking left behind
      const { fld } = A;
      hollow(fld, cx, cy, 13, 8, C('#2a2e38'), C('#4a505c'));
      fld.stamp(HELMET, cx - 6, cy - 3);
      for (let i = 0; i < 12; i += 1) fld.set(cx - 10 + i, cy + 6, i < 3 ? C('#d89400') : C('#c8d0dc')); fld.rect(cx - 8, cy + 5, 1, 3, C('#d89400')); // and a sword
    },
  },

  // ----- Gorge River
  canyon: {
    sky: ['#d8703a', '#f09a54', '#ffc27a', '#ffe2b0', '#fff2d8'],
    haze: '#ffe0bc',
    clouds: { tones: ['#fff6e8', '#ffe4c8', '#f8c4a0', '#e09a80'], n: 2, flat: 0.3, thick: 0.6, wide: 1.2 },
    turf: 'sand',
    stone: ['#f0c8a0', '#c88a60', '#8a4a30'],
    back(A) {
      const { sky, FS, VW } = A; const hz = C(this.haze); const r = rng(14);
      for (let sx = Math.round(VW * 0.86); sx < sky.w; sx += Math.round(VW * 1.7)) { const sy = Math.round(FS * 0.26); glow(sky, sx, sy, 26, C('#fff2d0'), 0.6); orb(sky, sx, sy, 9, pal('#ffffff', '#fff8dc', '#ffeeb4')); }
      const far = { top: mixc('#f0b890', hz, 0.5), lit: mixc('#e09a70', hz, 0.5), face: mixc('#cc8058', hz, 0.5), shade: mixc('#a8623e', hz, 0.5), band: mixc('#f4c8a0', hz, 0.5) };
      for (let x = -20; x < sky.w + 40; x += 70 + Math.floor(r() * 90)) mesa(sky, FS, x, 18 + Math.floor(r() * 34), Math.round(Math.min(FS * 0.5, 30 + r() * 22)), far, seedOf(r));
      const near = { top: C('#f0aa78'), lit: C('#dc8450'), face: C('#c4663c'), shade: C('#8e4228'), band: C('#f0b484') };
      for (let x = 30; x < sky.w + 40; x += 110 + Math.floor(r() * 130)) { const spire = r() < 0.35; mesa(sky, FS, x, spire ? 5 + Math.floor(r() * 3) : 14 + Math.floor(r() * 22), Math.round(Math.min(FS * 0.78, (spire ? 50 : 40) + r() * 34)), near, seedOf(r)); }
    },
    far(A) {
      const { fld, FS, BX, FW, r } = A; const cols = pal('#f0b484', '#d88a58', '#b8643a', '#8a4428'); const cactus = pal('#7ab45a', '#4a8a4a', '#2c5c3a');
      // a shelf of red rock in steps, with what grows in the dry
      const hgt = (x) => 6 + Math.round(vnoise(x, 0, 40, 3) * 3) * 4 + 2 * vnoise(x, 0, 7, 4);
      strip(A, hgt, (x, k, h) => (k === h - 1 ? cols[0] : k === 0 ? cols[3] : Math.floor((k + 2 * vnoise(x, 0, 20, 5)) / 4) % 2 ? cols[1] : cols[2]));
      A.along(0.66, (x) => { fld.stamp(WATERTOWER, x, FS - Math.round(hgt(x + 6)) - 15); fld.stamp(WINDMILL, x + 20, FS - Math.round(hgt(x + 24)) - 12); });
      for (let x = BX + 10 + Math.floor(r() * 16); x < FW;) {
        const y = FS - Math.round(hgt(x + 4)); const kind = r();
        if (kind < 0.45) { const h = 14 + Math.floor(r() * 12); fld.stamp(saguaro(h, seedOf(r), cactus, r() < 0.4 ? C('#fff3bf') : null), x - 4, y - h + 1); x += 26 + Math.floor(r() * 40); }
        else if (kind < 0.7) { for (const [dx, dy] of [[0, 0], [3, -2], [-2, -3], [2, -5]]) { fld.rect(x + dx, y - 3 + dy, 3, 3, cactus[1]); fld.set(x + dx, y - 3 + dy, cactus[0]); fld.set(x + dx + 2, y - 1 + dy, cactus[2]); } x += 18 + Math.floor(r() * 30); }
        else { const w = 9 + Math.floor(r() * 6); fld.stamp(crownTree(w, 6, seedOf(r), { leaf: pal('#e0d0a0', '#c8b078', '#a88a54', '#86683c', '#644a2c'), trunk: BARK }, { crown: 1, trunk: 0 }), x, y - 5); x += 16 + Math.floor(r() * 30); }
      }
    },
    frame(A) {
      const { fld, top, edge: e } = A; const cols = pal('#8ac466', '#4f944e', '#2c5c3a');
      // a great saguaro (drawn at twice the size), and a signpost
      const s = saguaro(38, 5, cols, C('#fff3bf'));
      for (let y = 0; y < s.h; y += 1) for (let x = 0; x < s.w; x += 1) if (s.on(x, y)) fld.rect(e - 4 + x * 2, top - s.h * 2 + 2 + y * 2, 2, 2, s.get(x, y));
      fld.stamp(SIGN, e + 34, top - 11);
    },
    props(A) {
      const { fld, BX, top, vis, at } = A; const r = rng(3);
      fld.stamp(SKULL, at(0.66), top - 4);
      for (let x = vis + 14 + Math.floor(r() * 10); x < BX - 4; x += 12 + Math.floor(r() * 16)) for (let i = -1; i <= 1; i += 1) for (let k = 0; k < 3 - Math.abs(i); k += 1) fld.set(x + i * 2, top - 1 - k, C(i ? '#c8b078' : '#e0d0a0'));
    },
    earth() {
      // sandstone, in bands of red, orange and cream
      const B = pal('#b8643a', '#d88a58', '#f0c090', '#a04a30', '#cc7448', '#e8a878', '#8a3c28');
      return (x, y, d0) => {
        const d = d0 + 12 * (vnoise(x, 0, 80, 51) - 0.5) + 2.5 * (vnoise(x, y, 10, 52) - 0.5);
        const band = Math.floor(d / 7); const f = wrap(d / 7, 1);
        let c = B[wrap(band * 3 + Math.floor(band / 4), B.length)];
        if (f > 0.75 && bayer(x, y) < (f - 0.75) * 3) c = B[wrap((band + 1) * 3 + Math.floor((band + 1) / 4), B.length)];
        const hsh = h2(x, y, 53);
        if (hsh < 0.04) c = lit(c, -0.14); else if (hsh > 0.975) c = lit(c, 0.14);
        return c;
      };
    },
    secret(A, cx, cy) { A.fld.stamp(DINO, cx - 15, cy - 6); },
    bed(A) { sandBed(A, ['#e8b888', '#8a5a34']); },
  },

  // ----- Emerald Pool
  emerald: {
    sky: ['#4f9edc', '#74b6e8', '#a2d2f0', '#d2ebf4', '#f6f0dc'],
    haze: '#cfd4e4',
    clouds: { tones: ['#ffffff', '#f4f8fc', '#dce8f4', '#b8cce4'], n: 3 },
    flowers: ['#f0503a', '#f8d84a', '#b48ae0', '#ffffff'],
    stone: ['#fce6cc', '#dc9a78', '#a45a4c'],
    bedStone: ['#f5d0b0', '#d08a6c', '#8e4a42'],
    moss: '#4a9a58',
    back(A) {
      // the temples of the canyon, far and near: cream crowns, red feet, the farthest gone violet
      const { sky, FS, VW } = A; const hz = C(this.haze); const r = rng(21);
      const row = (o) => temples(sky, FS, o);
      row({ x0: -30, x1: sky.w + 30, wide: [80, 130], tall: [0.42, 0.62], gap: [-24, 0], fadeTo: hz, k: 0.62, seed: 5, r });
      row({ x0: 10, x1: sky.w + 30, wide: [84, 140], tall: [0.6, 0.86], gap: [4, 50], fadeTo: hz, k: 0.2, seed: 9, r });
      woodedHills(sky, FS, { amp: Math.min(FS * 0.2, 20), low: 0.4, scale: 34, seed: 4, cols: fade(COTTON, hz, 0.34), bump: 3 });
    },
    far(A) {
      const { fld, FS, BX, FW, r } = A; const front = { leaf: COTTON, trunk: pal('#ae8c6c', '#6a4a42') }; const pine = PONDER;
      const hgt = (x) => 5 + Math.round(5 * vnoise(x, 0, 30, 3) + 2 * vnoise(x, 0, 6, 4));
      // cottonwoods and ponderosas behind the bank
      for (let x = BX + 8 + Math.floor(r() * 14); x < FW + 10;) {
        const k = r(); const y = FS - hgt(x + 8);
        if (k < 0.5) { const w = 24 + Math.floor(r() * 12); const h = 28 + Math.floor(r() * 12); fld.stamp(crownTree(w, h, seedOf(r), front, { crown: 0.72, trunk: 0.1 }), x, y - h + 3); x += w + Math.floor(r() * 16); }
        else if (k < 0.78) { const h = 38 + Math.floor(r() * 16); fld.stamp(pineTree(17, h, seedOf(r), pine), x, y - h + 3); x += 13 + Math.floor(r() * 12); }
        else x += 26 + Math.floor(r() * 30);
      }
      // the great alcove: a wall of red and cream with a hollow under it, two falls over its lip and
      // a hanging garden along its back
      A.along(0.56, (x) => alcove(A, x));
      // the near bank: grass over red rock, with boulders, brush and goblins that watch the floats
      strip(A, hgt, (x, k, h) => (k >= h - 2 ? (k === h - 1 ? C('#b8d470') : C('#7ea450')) : k === 0 ? C('#7a3a38') : (k + (vnoise(x, 0, 14, 7) > 0.5 ? 1 : 0)) % 4 === 0 ? C('#ecb088') : C('#c06a50')));
      const rock = pal('#f5d0b0', '#dc9a78', '#a45a4c'); let n = 0;
      for (let x = BX + 14 + Math.floor(r() * 16); x < FW;) {
        const y = FS - hgt(x + 5); const k = r();
        if (k < 0.24) { fld.stamp(GOBLIN(n % 3 !== 1), x, y - 15); n += 1; x += 34 + Math.floor(r() * 40); }
        else if (k < 0.55) { const rx = 4 + r() * 4; stoneAt(fld, x + 4, y + 1, rx, rx * 0.7, rock, x); x += 16 + Math.floor(r() * 26); }
        else { const w = 11 + Math.floor(r() * 9); const h = 7 + Math.floor(r() * 4); const b = crownTree(w, h, seedOf(r), { leaf: r() < 0.5 ? COTTON : pal('#dce0b0', '#b8c890', '#8ca67c', '#6e8a68', '#4c6a54'), trunk: BARK }, { crown: 1, trunk: 0 }); fld.stamp(b, x, y - h + 2); x += w + 4 + Math.floor(r() * 24); }
      }
    },
    frame(A) {
      const { fld, top, edge: e } = A; const bark = pal('#d08a60', '#b0684a', '#7a4438');
      // an old ponderosa, its boughs over the bank, and condor number 4 on one of them
      trunk(fld, e + 7, 0, top + 1, 12, 17, bark, 4);
      for (let y = 5; y < top; y += 9) for (let i = 0; i < 9; i += 1) if (h2(i, y, 6) < 0.6) fld.set(e + 1 + i * 1.5, y + Math.round(Math.sin(i) * 1.5), C('#6a3830'));
      const bough = (y, len, dir, seed) => {
        for (let i = 0; i < len; i += 1) { const yy = y + Math.round(Math.sin(i / len * 2.6) * 5); fld.set(e + 7 + dir * (6 + i), yy, bark[1]); fld.set(e + 7 + dir * (6 + i), yy + 1, bark[2]); }
        for (let i = 6; i < len + 6; i += 7) {
          const cx = e + 7 + dir * (6 + i); const cy = y + Math.round(Math.sin(i / len * 2.6) * 5) - 2 + Math.round((h2(i, seed, 3) - 0.5) * 5);
          // a tuft of long needles, fanning out
          for (let a = 0; a < 22; a += 1) { const an = (a / 22) * TAU; const L = 5 + 3 * h2(a, i, seed); for (let k = 1; k < L; k += 0.5) fld.set(cx + Math.cos(an) * k, cy + Math.sin(an) * k * 0.72, PONDER.leaf[clamp(Math.round(1.6 + Math.sin(an) * 1.6 + (h2(a, 2, seed) - 0.5) * 1.4), 0, 4)]); }
        }
      };
      bough(7, 52, 1, 2); bough(7, 24, -1, 5); const by = Math.max(30, top - 62); bough(by, 30, 1, 8);
      fld.stamp(CONDOR, e + 41, by - 8);
    },
    earth() {
      // Zion's own layer cake: cream sandstone, then red in crossed layers, then dark red mudstone
      const B = pal('#f5d8b4', '#e8b48e', '#d88a64', '#c06a50', '#a4504a', '#803c42');
      return (x, y, d0) => {
        const d = d0 + 14 * (vnoise(x, 0, 70, 51) - 0.5) + 3 * (vnoise(x, y, 10, 52) - 0.5);
        const v = clamp(d / 30, 0, 4.6); let c = d < 7 + bayer(x, y) * 4 ? C('#7a4a3a') : dith(B, v, x, y);
        // layers of old sand dunes: each bed leans its own way
        const bed = Math.floor(d / 23); const lean = bed % 2 ? 0.42 : -0.3; const f = wrap((y + x * lean + 3 * vnoise(x, y, 26, 56)) / 6, 1);
        if (d > 9 && f < 0.2) c = lit(c, -0.13); else if (d > 9 && f > 0.82) c = lit(c, 0.16);
        if (d > 9 && wrap(d / 23, 1) < 0.07) c = lit(c, -0.26);
        const hsh = h2(x, y, 53); if (hsh < 0.03) c = lit(c, -0.14); else if (hsh > 0.98) c = lit(c, 0.14);
        return c;
      };
    },
    secret(A, cx, cy) {
      // so that is where all the picnics went: a rock squirrel's den
      hollow(A.fld, cx, cy, 14, 10, C('#4a2430'), C('#8a4a40'));
      A.fld.stamp(SNACKS, cx - 9, cy - 5);
    },
    bed(A) {
      // ripples in red sand, and three-toed prints where a dinosaur once waded
      const { fld, BX, FW, bedF } = A; const r = rng(12); const lt = C('#f8cfa8'); const dk = C('#8a4438');
      for (let x = BX + 10; x < FW - 8; x += 9 + Math.floor(r() * 12)) { const len = 4 + Math.floor(r() * 6); const down = 2 + Math.floor(r() * 5); for (let i = 0; i < len; i += 1) { const y = bedF(x + i) + down; fld.set(x + i, y, lt); fld.set(x + i, y + 1, mixc(dk, fld.get(x + i, y + 1), 0.6)); } }
    },
  },

  // ----- Candy Pond
  rainbow: {
    sky: ['#8fe0d0', '#b8f4e4', '#e4faf2', '#ffeaf3', '#ffd2e6'],
    haze: '#fff0f6',
    clouds: { tones: ['#ffffff', '#ffe6f1', '#ffc4dd', '#f79ac0'], n: 5 },
    turf: 'icing',
    stones: 0,
    back(A) {
      const { sky, FS, VW } = A; const hz = C(this.haze);
      // the rainbow
      const bands = pal('#ff8787', '#ffb46a', '#ffe066', '#8ce99a', '#74c0fc', '#b197fc');
      for (let cx = Math.round(VW * 0.62); cx < sky.w + VW; cx += Math.round(VW * 1.5)) {
        const R = Math.round(Math.min(VW * 0.34, FS * 1.02)); const wd = Math.max(3, Math.round(R / 22));
        for (let y = 0; y < FS; y += 1) for (let x = Math.max(0, cx - Math.round(R * 1.5)); x < Math.min(sky.w, cx + R * 1.5); x += 1) {
          const e = Math.hypot((x - cx) / 1.4, y - (FS + 6)); const k = (R - e) / wd; if (k < 0 || k >= 6) continue;
          if (bayer(x, y) < 0.14 + 0.5 * clamp(1 - (FS - y) / 16, 0, 1)) continue; // it fades into the mist at its feet
          sky.set(x, y, mixc(bands[Math.floor(k)], hz, 0.12));
        }
      }
      // hills of ice cream, each with its topping run down it
      const scoop = (seed, amp, scale, cols, top) => { const hgt = (x) => amp * (0.3 + 0.7 * vnoise(x, 0, scale, seed)); softHills(sky, FS, { amp, low: 0.3, scale, seed, cols }); for (let x = 0; x < sky.w; x += 1) { const h = Math.round(hgt(x)); const drip = 3 + Math.round(3 * Math.max(0, Math.sin(x * 0.5 + seed)) + 0.2 * h); for (let k = 0; k < Math.min(h, drip); k += 1) sky.set(x, FS - h + k, k === 0 ? WHITE : top); if (h > 6 && h2(x, seed, 3) < 0.1) sky.set(x, FS - h + drip + 2 + Math.floor(h2(x, seed, 4) * Math.max(1, h - drip - 3)), C(['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c'][x % 4])); } };
      scoop(4, Math.min(FS * 0.5, 50), 90, fade(pal('#ffffff', '#fff0f6', '#ffd0e4', '#f8a8cc'), hz, 0.4), mixc('#fff8e8', hz, 0.3));
      scoop(9, Math.min(FS * 0.34, 34), 54, fade(pal('#ffffff', '#e6fff4', '#b8f0d4', '#8adcb8'), hz, 0.15), C('#fff4f8'));
    },
    far(A) {
      const { fld, FS, BX, FW, r } = A;
      const pairs = [['#ff6b6b', '#ffffff'], ['#4dabf7', '#ffffff'], ['#69db7c', '#fff3bf'], ['#f783ac', '#b197fc'], ['#ffa94d', '#fff3bf']];
      A.along(0.4, (x) => fld.stamp(GINGERBREAD, x, FS - 3 - 10));
      for (let x = BX + 6 + Math.floor(r() * 10); x < FW;) {
        const kind = r();
        if (kind < 0.5) { const rad = 5 + Math.floor(r() * 5); const st = 6 + Math.floor(r() * 10); const [a, b] = pairs[Math.floor(r() * pairs.length)]; fld.stamp(lollipop(rad, st, a, b, x), x, FS - 3 - rad * 2 - st); x += rad * 2 + 6 + Math.floor(r() * 24); }
        else if (kind < 0.75) { // a candy cane
          const h = 12 + Math.floor(r() * 8);
          for (let k = 0; k < h; k += 1) for (let i = 0; i < 2; i += 1) fld.set(x + i, FS - 3 - k, Math.floor((k + i) / 2) % 2 ? C('#e03131') : WHITE);
          for (let a = 0; a <= 10; a += 1) { const px = x + 3 - Math.round(Math.cos((a / 10) * Math.PI) * 3); const py = FS - 3 - h - Math.round(Math.sin((a / 10) * Math.PI) * 3); fld.set(px, py, a % 4 < 2 ? C('#e03131') : WHITE); fld.set(px + 1, py, a % 4 < 2 ? C('#e03131') : WHITE); }
          x += 14 + Math.floor(r() * 24);
        } else { // a gumdrop
          const rad = 4 + Math.floor(r() * 3); const col = C(pairs[Math.floor(r() * pairs.length)][0]);
          for (let dy = -rad; dy <= 0; dy += 1) for (let dx = -rad; dx <= rad; dx += 1) if (dx * dx + dy * dy * 1.3 <= rad * rad) fld.set(x + rad + dx, FS - 3 + dy, dx + dy < -rad * 0.6 ? lit(col, 0.45) : dx > rad * 0.5 ? lit(col, -0.2) : h2(dx, dy, x) < 0.12 ? WHITE : col);
          x += rad * 2 + 6 + Math.floor(r() * 20);
        }
      }
      // the far bank is icing, run down into the pond
      strip(A, (x) => 3 + 2 * Math.max(0, Math.sin(x * 0.4)), (x, k, h) => (k === h - 1 ? WHITE : k === 0 ? C('#f4c0d8') : C('#fff0f6')));
    },
    frame(A) {
      const { fld, top, edge: e } = A;
      fld.stamp(lollipop(24, 66, '#ff6b6b', '#ffffff', 1), e - 8, top - 112);
      fld.stamp(lollipop(11, 30, '#4dabf7', '#fff3bf', 3), e + 36, top - 50);
    },
    props(A) {
      // candy flowers in the icing
      const { fld, BX, top, vis } = A; const r = rng(6); const cols = ['#ff6b6b', '#ffd43b', '#4dabf7', '#b197fc', '#ffffff'];
      for (let x = vis + 12 + Math.floor(r() * 8); x < BX - 4; x += 10 + Math.floor(r() * 12)) { const c = C(cols[Math.floor(r() * cols.length)]); fld.rect(x, top - 4, 1, 3, WHITE); fld.rect(x - 1, top - 6, 3, 3, c); fld.set(x, top - 5, WHITE); }
    },
    earth() {
      // the bank is a layer cake
      const sponge = pal('#f8dc98', '#f0c878', '#d8a858'); const choc = pal('#8a5a34', '#6e4426', '#523018');
      return (x, y, d0) => {
        const d = d0 + 4 * (vnoise(x, 0, 60, 51) - 0.5);
        const k = ((d - 4) % 62 + 62) % 62; const tier = Math.floor((d - 4) / 62);
        if (k < 26) { const n = vnoise(x, y, 4, 54 + tier); return n < 0.2 ? sponge[2] : h2(x, y, 53) < 0.06 ? sponge[0] : sponge[1]; }
        if (k < 31) return k === 26 ? WHITE : C('#fff4e4');
        if (k < 35) return bayer(x, y) < 0.3 ? C('#ff8fb0') : C('#e64980');
        if (k < 57) { const n = vnoise(x, y, 4, 64 + tier); return n < 0.2 ? choc[2] : h2(x, y, 55) < 0.05 ? choc[0] : choc[1]; }
        return k === 57 ? WHITE : h2(x >> 1, y, 56) < 0.2 ? C(['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c'][(x >> 1) % 4]) : C('#fff4e4');
      };
    },
    secret(A, cx, cy) {
      // gummy bears baked into the cake
      const { fld } = A;
      fld.stamp(GUMMY('#e03131', '#ff8787'), cx - 12, cy - 5); fld.stamp(GUMMY('#2f9e44', '#8ce99a'), cx - 1, cy + 3); fld.stamp(GUMMY('#f59f00', '#ffe066'), cx + 10, cy - 7);
    },
    bed(A) {
      // sprinkles and gumdrops on the sugar
      const { fld, BX, FW, bedF } = A; const r = rng(5); const cols = ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#b197fc'];
      for (let x = BX + 8; x < FW - 2; x += 3 + Math.floor(r() * 7)) { const c = C(cols[Math.floor(r() * cols.length)]); const y = bedF(x) + 1 + Math.floor(r() * 6); fld.set(x, y, c); fld.set(x + (r() < 0.5 ? 1 : 0), y + (r() < 0.5 ? 1 : 0), c); }
    },
  },

  // ----- Star Lake
  spires: {
    sky: ['#0c0626', '#190d3e', '#2a1a62', '#3c2880', '#5a3a9c'],
    haze: '#6a4ab0',
    turf: 'sand',
    beams: 0.6,
    stone: ['#b8a0ff', '#7c5ce0', '#3a2484'],
    back(A) {
      const { sky, FS, VW } = A;
      // clouds of colored light between the stars
      for (let y = 0; y < FS; y += 1) for (let x = 0; x < sky.w; x += 1) {
        const n = vnoise(x, y * 1.5, 46, 3) * 0.7 + vnoise(x, y, 13, 4) * 0.3; const m = vnoise(x + 300, y * 1.5, 52, 5) * 0.7 + vnoise(x, y, 11, 6) * 0.3;
        if (n > 0.56 && bayer(x, y) < (n - 0.56) * 4) sky.set(x, y, mixc(sky.get(x, y), '#d050c8', 0.5));
        else if (m > 0.6 && bayer(x, y) < (m - 0.6) * 4) sky.set(x, y, mixc(sky.get(x, y), '#3ac0e8', 0.45));
      }
      A.live.stars = starField(sky, FS - 4, Math.round((sky.w * FS) / 50), 9, pal('#ffffff', '#ffe9a8', '#e0c8ff', '#a8e0ff', '#ffc8e8'));
      // a ringed planet
      for (let px = Math.round(VW * 0.78); px < sky.w; px += Math.round(VW * 1.6)) {
        const py = Math.round(FS * 0.3); const ring = (front) => { for (let a = 0; a < TAU; a += 0.02) { if ((Math.sin(a) > 0) !== front) continue; const x = Math.round(px + Math.cos(a) * 21 + Math.sin(a) * 2); const y = Math.round(py + Math.sin(a) * 5 - Math.cos(a) * 3); sky.set(x, y, C('#fff3bf')); sky.set(x, y + 1, C('#e8b860')); } };
        ring(false); orb(sky, px, py, 11, pal('#fff0c0', '#ffc878', '#e88a50', '#a85060', '#5a3070'), (x, y, c) => ((y - py + 20) % 5 === 0 ? mixc(c, '#a85060', 0.35) : null)); ring(true);
      }
      // mountains of crystal, their tips alight
      peaks(sky, FS, { seed: 5, gap: [40, 90], hgt: [Math.min(FS * 0.3, 26), Math.min(FS * 0.62, 62)], slope: [1.3, 2.2], cols: { lit: C('#7a5ad8'), dark: C('#34207c'), snow: C('#e8dcff'), snowDark: C('#a890f0') }, snow: 0.16, haze: [C('#4a2e98'), 0.5], hazeH: 14 });
      // islands that float
      for (let ix = Math.round(VW * 0.3); ix < sky.w; ix += Math.round(VW * 0.9)) {
        const iy = Math.round(FS * (0.34 + 0.16 * h2(ix, 1, 2))); const w = 14 + Math.floor(h2(ix, 2, 2) * 10);
        for (let k = 0; k < w * 0.7; k += 1) { const half = Math.round((w / 2) * (1 - k / (w * 0.7)) ** 0.7); for (let i = -half; i <= half; i += 1) sky.set(ix + i, iy + k, k < 2 ? C('#ffd43b') : i < -half * 0.3 ? C('#6a48c8') : C('#3a2484')); }
        sky.stamp(crystal(5, 12, pal('#ffffff', '#fff3bf', '#fcc419', '#e67700')), ix - 4, iy - 12); sky.stamp(crystal(4, 8, pal('#ffffff', '#e0c8ff', '#9775fa', '#5f3dc4')), ix + 2, iy - 8);
      }
    },
    far(A) {
      const { fld, FS, BX, FW, r } = A; const gold = pal('#ffffff', '#fff3bf', '#fcc419', '#e67700'); const viol = pal('#ffffff', '#dcc8ff', '#9775fa', '#5f3dc4'); const cyan = pal('#ffffff', '#c8f4ff', '#66d9e8', '#1098ad');
      for (let x = BX + Math.floor(r() * 10); x < FW;) {
        const n = 1 + Math.floor(r() * 4);
        for (let i = 0; i < n; i += 1) { const w = 4 + Math.floor(r() * 5); const h = 10 + Math.floor(r() * 30); const lean = (r() - 0.5) * 0.3; const k = r(); fld.stamp(crystal(w, h, k < 0.45 ? viol : k < 0.85 ? gold : cyan, lean), x + i * 5 - (lean < 0 ? Math.round(-lean * h) : 0), FS - 2 - h); }
        x += n * 5 + 6 + Math.floor(r() * 30);
      }
      strip(A, (x) => 3 + 1.5 * vnoise(x, 0, 14, 3), (x, k, h) => (k === h - 1 ? C('#ffe066') : k === 0 ? C('#2a1a66') : C('#5f3dc4')));
    },
    frame(A) {
      const { fld, top, edge: e } = A; const viol = pal('#ffffff', '#dcc8ff', '#9775fa', '#5f3dc4'); const gold = pal('#ffffff', '#fff3bf', '#fcc419', '#e67700'); const cyan = pal('#ffffff', '#c8f4ff', '#66d9e8', '#1098ad');
      fld.stamp(crystal(14, 78, viol, -0.1), e - 4, top - 76); fld.stamp(crystal(20, 104, gold, 0.03), e + 4, top - 102); fld.stamp(crystal(12, 58, cyan, 0.22), e + 22, top - 56); fld.stamp(crystal(8, 30, viol, 0.4), e + 34, top - 28);
      A.live.glints = [[e + 14, top - 100], [e + 1, top - 74], [e + 45, top - 54]];
    },
    props(A) {
      // star flowers in the gold sand
      const { fld, BX, top, edge } = A; const r = rng(7);
      for (let x = edge + 50 + Math.floor(r() * 8); x < BX - 4; x += 10 + Math.floor(r() * 14)) { fld.rect(x, top - 3, 1, 3, C('#9775fa')); for (const [dx, dy] of [[0, -4], [-1, -4], [1, -4], [0, -5], [0, -3]]) fld.set(x + dx, top + dy, dx || dy !== -4 ? C('#fff3bf') : WHITE); }
    },
    earth(A, L) {
      // violet rock with crystals grown in it
      const s = [lit(L[2], 0.16), L[2], lit(L[2], -0.2), lit(L[2], -0.4)]; const gem = [C('#66d9e8'), C('#f783ac'), C('#ffe066'), C('#b197fc')];
      return (x, y, d0) => {
        const d = d0 + 12 * (vnoise(x, 0, 60, 51) - 0.5) + 3 * (vnoise(x, y, 9, 52) - 0.5);
        if (d < 9 + bayer(x, y) * 3) return h2(x, y, 53) < 0.06 ? L[0] : L[1];
        const band = Math.floor(d / 16); let c = s[Math.min(3, wrap(band, 3) + (d > 110 ? 1 : 0))];
        // crystals: little diamonds, set on a slanting grid
        const gx = Math.floor((x + band * 7) / 17); const gy = Math.floor(y / 15);
        if (h2(gx, gy, 59) < 0.42) { const cx = gx * 17 - band * 7 + 4 + Math.floor(h2(gx, gy, 60) * 9); const cy = gy * 15 + 4 + Math.floor(h2(gx, gy, 61) * 7); const rad = 1 + Math.floor(h2(gx, gy, 62) * 2.6); const e = Math.abs(x - cx) + Math.abs(y - cy); if (e <= rad) return e === 0 ? WHITE : x < cx || y < cy ? gem[wrap(gx + gy, 4)] : lit(gem[wrap(gx + gy, 4)], -0.3); }
        const hsh = h2(x, y, 53);
        if (hsh < 0.04) c = lit(c, -0.2); else if (hsh > 0.975) c = lit(c, 0.2);
        return c;
      };
    },
    stones: 0,
    secret(A, cx, cy) {
      // a star that fell, asleep
      const { fld } = A;
      hollow(fld, cx, cy, 14, 10, C('#1a0f40'), C('#3a2478'));
      for (let dy = -9; dy <= 9; dy += 1) for (let dx = -13; dx <= 13; dx += 1) { const d = Math.hypot(dx, dy * 1.3); if (d < 12 && d > 6 && bayer(cx + dx, cy + dy) < 0.5 - (d - 6) / 12) fld.set(cx + dx, cy + dy, C('#6a48c8')); }
      fld.stamp(STAR, cx - 5, cy - 6);
    },
    bed(A) { sandBed(A, ['#fff3bf', '#c86400']); },
  },
};

/** A sandy bed: ripples in the sand, a few shells. cols: [light, dark]. */
function sandBed(A, cols) {
  const { fld, BX, FW, bedF } = A; const r = rng(12); const lt = C(cols[0]); const dk = C(cols[1]);
  for (let x = BX + 10; x < FW - 8; x += 9 + Math.floor(r() * 12)) {
    const len = 4 + Math.floor(r() * 6); const down = 2 + Math.floor(r() * 5);
    for (let i = 0; i < len; i += 1) { const y = bedF(x + i) + down + Math.round(Math.sin((Math.PI * i) / (len - 1)) * -1); fld.set(x + i, y, lt); fld.set(x + i, y + 1, mixc(dk, fld.get(x + i, y + 1), 0.6)); }
  }
  for (let x = BX + 30 + Math.floor(r() * 40); x < FW - 8; x += 60 + Math.floor(r() * 90)) fld.stamp(r() < 0.5 ? SHELL : STARFISH, x, bedF(x + 2) - 2);
}

const CORALS = ['#ff8787', '#f783ac', '#ffa94d', '#b197fc', '#ffd43b', '#ff6b6b'];
/** A coral growing up from (x, y): a brain, a branching one or a sea fan, as r() falls. */
export function coralAt(fld, x, y, r) {
  const col = C(CORALS[Math.floor(r() * CORALS.length)]); const kind = r();
  if (kind < 0.35) { // a brain coral: a dome with wandering grooves
    const rad = 5 + Math.floor(r() * 5);
    for (let dy = -rad; dy <= 0; dy += 1) for (let dx = -rad; dx <= rad; dx += 1) { if (dx * dx + dy * dy * 1.6 > rad * rad) continue; const groove = Math.sin(dx * 1.3 + Math.sin(dy * 1.1 + x) * 1.5) > 0.45; fld.set(x + dx, y + dy, groove ? lit(col, -0.3) : dx + dy * 1.2 < -rad * 0.5 ? lit(col, 0.3) : col); }
  } else if (kind < 0.75) { // a branching coral
    const grow = (px, py, a, len, d) => { for (let i = 0; i < len; i += 1) { const qx = Math.round(px + Math.cos(a) * i); const qy = Math.round(py + Math.sin(a) * i); fld.set(qx, qy, col); fld.set(qx + 1, qy, lit(col, -0.25)); if (i === len - 1 && d > 1) fld.set(qx, qy - 1, lit(col, 0.45)); } if (d < 3) for (const da of [-0.55, 0.5]) grow(px + Math.cos(a) * len, py + Math.sin(a) * len, a + da + (r() - 0.5) * 0.3, len * 0.72, d + 1); };
    grow(x, y, -Math.PI / 2, 5 + r() * 4, 0);
  } else { // a sea fan: a flat lattice
    const rad = 7 + Math.floor(r() * 5);
    for (let dy = -rad; dy <= 0; dy += 1) for (let dx = -rad; dx <= rad; dx += 1) { const d = Math.hypot(dx, dy); if (d > rad) continue; const a = Math.atan2(-dy, dx); if (Math.floor(a * 7) % 2 === 0 || Math.round(d) % 3 === 0) fld.set(x + dx, y + dy, Math.round(d) % 3 === 0 ? lit(col, -0.2) : col); }
    fld.rect(x, y - 1, 1, 2, lit(col, -0.4));
  }
}
