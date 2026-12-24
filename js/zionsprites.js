// Zion Canyon's moving things, drawn as sprites (zionlife.js moves them): the raft and its crew,
// the mountain bike, the tortoise on its skateboard, the bighorn rams, the squirrel gang, the
// condor with its number, a wild turkey and her poults, a beaver, and the dancing dinosaur
// skeleton. Each comes back as a little canvas; the facing ones face east (mirror for west).

import { inEll, pixelBuffer, line } from './pixelkit.js';
import { ZN, zspr, raftB, goblinF } from './zionart.js';

/** Paints into a fresh w x h canvas. */
function sheet(w, h, paint) {
  const out = pixelBuffer(w, h);
  paint(out.px);
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!c) return out;
  c.width = w; c.height = h;
  out.put(c.getContext('2d'));
  return c;
}
const SHADE = 'rgba(44,26,60,0.26)';
const edge = (lit, dark) => ({ outline: (tag, side) => (side === 'top' || side === 'left' ? lit : dark) });
/** A letter-grid drawing: pal maps letters to colors ('.' empty). */
const art = (b, rows, pal, X = 0, Y = 0) => rows.forEach((r, y) => { for (let x = 0; x < r.length; x += 1) { const c = pal[r[x]]; if (c) b.set(X + x, Y + y, c, 'fur'); } });
const picture = (rows, pal, lit, dark, shade = true) => {
  const w = Math.max(...rows.map((r) => r.length));
  return sheet(w + 4, rows.length + 4, (px) => {
    if (shade) { px(4, rows.length + 2, SHADE, w - 4, 1); px(6, rows.length + 3, SHADE, w - 8, 1); }
    zspr(px, 2, 2, w, rows.length, (b) => art(b, rows, pal), edge(lit, dark));
  });
};

// ---------- the river ----------

/** The raft on the water (38 x 21, its middle at 19, 10). */
export const raft = () => sheet(38, 21, (px) => zspr(px, 2, 2, 34, 17, (b) => raftB(b)));

// the crew, from the waist up, in helmets and orange life jackets: the otter who guides, a frog, a badger
const CREW = {
  otter: { f: '#9a6a48', l: '#e8cca4', d: '#6e4832', h: '#e84a3a', H: '#ff8a70' },
  frog: { f: '#6ab44a', l: '#c8e88a', d: '#448a3a', h: '#f8c83a', H: '#ffe88a' },
  badger: { f: '#8a8694', l: '#fbf6ee', d: '#4a4654', h: '#4a90ea', H: '#9accff' },
};
const CREW_ROWS = {
  calm: ['...HHhh..', '..HHhhhh.', '..hhhhhh.', '.fkfffkf.', '.ffllllf.', '.dflkllf.', '..dfllf..', '.JjjyjjJ.', 'fJjjyjjJf', 'fJjjyjjJf'],
  yell: ['...HHhh..', '..HHhhhh.', 'f.hhhhhhf', 'ffkfffkff', 'fffllllff', '.fflrrlf.', '..dlrrf..', '..JjyjJ..', '..JjyjJ..', '..JjyjJ..'],
};
/** One of the crew: who (CREW), pose 'calm' or 'yell' (arms up). 13 x 14, sitting on row 12. */
export const crew = (who, pose = 'calm') => sheet(13, 14, (px) => zspr(px, 2, 2, 9, 10, (b) => art(b, CREW_ROWS[pose], { ...CREW[who], k: '#1e1418', r: '#c83a4a', J: '#d8621e', j: '#f8923a', y: '#fff0a0' }), edge('#5a3a34', '#2c1a28')));
export const CREW_KINDS = Object.keys(CREW);

const FISH = ['....gg....', '.gggGGGg.g', 'gkGGGppGgg', '.wwwwwww.g', '...ww.....'];
export const trout = () => picture(FISH, { g: '#6a8a5a', G: '#8cb070', k: '#1a1a20', p: '#f07a8a', w: '#f4ecd0' }, '#3a5a44', '#223a34', false);
const BEAVER = ['.bb......bb.', 'bBBbbbbbbBBb', 'bBBBBBBBBBBb', 'bBkBBBBBBkBb', 'bBBBBnnBBBBb', 'bBBBdnndBBBb', '.BBBdttdBBB.', '..BBBttBBB..'];
export const beaver = () => picture(BEAVER, { b: '#a8744a', B: '#8a5a3a', k: '#1a1218', n: '#3a2420', t: '#fff4d8', d: '#c8946a' }, '#5a3a2a', '#2c1c20', false);
export const beaverTail = () => picture(['..tttt..', '.tTtTtTt', '.TtTtTtT', '.tTtTtTt', '..TtTt..', '...tt...', '...tt...'], { t: '#6a5450', T: '#4a3a3c' }, '#3a2a2c', '#1e1418', false);

// ---------- the slickrock ----------

/** The mountain bike, facing east, wheels turning (frame 0..1). 28 x 18, its wheels on row 16. */
export const bike = (frame = 0) => sheet(28, 18, (px) => {
  const wheel = (cx, cy) => {
    for (let a = 0; a < 36; a += 1) { const t = (a / 36) * Math.PI * 2; px(Math.round(cx + Math.cos(t) * 4.6), Math.round(cy + Math.sin(t) * 4.6), '#2a2632'); }
    for (let a = 0; a < 3; a += 1) { const t = (a / 3) * Math.PI + (frame ? 0.52 : 0); for (let k = -3; k <= 3; k += 1) px(Math.round(cx + Math.cos(t) * k), Math.round(cy + Math.sin(t) * k), '#b8b4c4'); }
    px(cx, cy, '#f4f0f8');
  };
  wheel(6, 11); wheel(21, 11);
  const seg = (x0, y0, x1, y1, c) => line(x0, y0, x1, y1, (x, y) => { px(x, y + 1, '#7a2230'); px(x, y, c); });
  seg(6, 11, 10, 5, '#f0503e'); seg(10, 5, 18, 4, '#ff8066'); seg(18, 4, 13, 11, '#f0503e'); seg(13, 11, 6, 11, '#d8402e'); seg(10, 5, 13, 11, '#f0503e'); seg(18, 3, 21, 11, '#c8c4d4');
  px(8, 3, '#2a2632', 5, 2); px(16, 1, '#2a2632', 5, 1); px(17, 2, '#6a6478', 2, 2); px(frame ? 11 : 13, 13, '#2a2632', 3, 1);
});

/** A desert tortoise in a helmet, riding a skateboard as if it did so every day. */
export const tortoise = () => sheet(32, 24, (px) => {
  px(5, 21, SHADE, 22, 1);
  zspr(px, 2, 2, 28, 19, (b) => {
    for (let y = 0; y < 12; y += 1) for (let x = 0; x < 20; x += 1) if (inEll(x, y, 9.5, 10, 9, 9.5) && y < 11) b.set(x, y + 2, y > 9 ? '#d8b474' : ((x + (y >> 2) * 3) % 6 === 0 || y % 4 === 3) ? '#5e4430' : x + y < 11 ? '#b88c50' : '#94683c', 'fur');
    art(b, ['.HHhh.', 'HHhhhh', 'ffffff', 'fwkffk', 'ffffff', '.dfff.', '.dff..'], { H: '#8ad4ff', h: '#3a90e0', f: '#a8a070', w: '#fff8e0', k: '#1e1418', d: '#7c7650' }, 19, 1);
    b.rect(17, 8, 4, 4, '#a8a070', 'fur'); for (const x of [3, 14]) b.rect(x, 12, 4, 3, '#8a8258', 'fur');
    b.rect(0, 15, 25, 2, '#e85a8a', 'red'); b.set(0, 14, '#e85a8a', 'red'); b.set(25, 14, '#e85a8a', 'red'); b.rect(1, 15, 23, 1, '#ff9abc', 'red');
    for (const x of [4, 18]) { b.rect(x, 17, 3, 2, '#fff0a0', 'gold'); }
  });
});

// ---------- on the rocks ----------

const RAM = {
  stand: ['..............hhhhhh.......', '............hhhHHHHhh......', '...........hhHHddddHhh.....', '...........hHHdffffdHhff...', '...........hHdfffffffhfff..', '...........hHdffffhh.ffkff.', '...........hHHdffhh..fffwww', '...llllll..hhHHdHh..ffffwwk', '.lllllllllllhhHHHh.ffffww..', 'wlllllllllllllhhh.ffff.....', 'wwllllllllllllllfffff......', 'wwlllllmmmmmmllllfff.......', '.wllmmmmmmmmmmmllff........', '...mmmm.....mmmmm..........', '...mm.mm.....mm.mm.........', '...ww.ww.....ww.ww.........', '...kk.kk.....kk.kk.........'],
  charge: ['...........................', '...llllllllll..hhhhhh......', '.lllllllllllllhhHHHHhh.....', 'wllllllllllllhhHddddHhh....', 'wwlllllllllllhHdffffdHh....', 'wwllllmmmmmmlhHdffffffhff..', '.wllmmmmmmmmmhHHdffhh.fkff.', '...mmmm...mmmmhHHdHh.fffwww', '..mm..mm.mm..mmhHHh.ffffwwk', '.mm....mmm....mm.....fww...', 'ww.....ww......ww..........', 'kk.....kk......kk..........'],
  dizzy: ['..............hhhhhh.......', '............hhhHHHHhh......', '...........hhHHddddHhh.....', '...........hHHdffffdHhff...', '...........hHdfffffffhfff..', '...........hHdffffhh.fxfxf.', '...........hHHdffhh..ffxfww', '...llllll..hhHHdHh..fxfxwwk', '.lllllllllllhhHHHh.ffffwr..', 'wlllllllllllllhhh.ffff.rr..', 'wwllllllllllllllfffff......', 'wwlllllmmmmmmllllfff.......', '.wllmmmmmmmmmmmllff........', '..mmmm.......mmmmm.........', '..mm..mm....mm...mm........', '.ww....ww..ww.....ww.......', '.kk....kk..kk.....kk.......'],
};
/** A desert bighorn ram, facing east: pose 'stand', 'charge' or 'dizzy'. */
export const ram = (pose = 'stand') => picture(RAM[pose], { h: '#f0dca8', H: '#cfa968', d: '#8a6238', f: '#a87a58', l: '#b88c66', m: '#94684a', w: '#fbf3e4', k: '#2a1c20', x: '#2a1c20', r: '#f07a8a' }, '#7a5640', '#3e2a2a');

const CONDOR_FLY = [
  ['w.w.................................w.w', 'kwkwk.............................kwkwk', '.kkkkkk.........................kkkkkk.', '..kkkkkkkk.......rr.........kkkkkkkk...', '....kwwwwkkkkkk.rrroo.kkkkkkwwwwk......', '.......wwwwwwkkkkkkkkkkkwwwwww.........', '............kkTTkkkkkkkk...............', '..............TTkkkkkk.................', '................kkkk...................'],
  ['.................rr....................', '................rrroo..................', '..........kkkkkkkkkkkkkkkk.............', '......kkkkwwwkTTkkkkkkwwwkkkkk.........', '...kkkkwwwww..TTkkkkkk..wwwwwkkkkk.....', '.kkkkkkww.......kkkk.......wwkkkkkkk...', 'kwkwk............................kwkwk.', 'w.w................................w.w.'],
];
/** A California condor soaring, a number tag on its wing (frame 0 gliding, 1 with its wings down). */
export const condor = (frame = 0) => picture(CONDOR_FLY[frame], { k: '#2a2632', w: '#e8e4ec', r: '#f0785a', o: '#fbe8c8', T: '#ffd23a' }, '#4a4456', '#14101c', false);
/** The condor standing, hunched, having a good look at you. */
export const condorSit = () => picture(['......rrr...', '.....rrrkroo', '.....rrrrrro', '......rrr...', '....KKKKK...', '...kkkkkkk..', '..kkTTTkkkk.', '..kkT4Tkkkk.', '..kkTTTkkkk.', '..kkkkkkkkk.', '.kkkkkkkkk..', '.kkkkkkkk...', 'kkkk.p.p....', 'kk...p.p....', '....pp.pp...'], { k: '#2e2a38', K: '#4a4456', r: '#f0785a', o: '#fbe8c8', T: '#ffd23a', 4: '#2a2632', p: '#d8a0a0' }, '#5a5468', '#14101c');

// ---------- the valley's thieves and wanderers ----------

const SQ = { f: '#a87a50', F: '#c89a68', l: '#f4dfb8', d: '#7a5438', k: '#1e1418', t: '#8e6644', T: '#c4a07a', b: '#f0d49a', g: '#6ab04a', r: '#e84a4a' };
const SQUIRREL = {
  sit: ['..tTt.........', '.tTTTt..f.f...', '.tTTTt..ffff..', '.tTTt..ffkffk.', '..tTt..ffllfk.', '..tTTt..flll..', '...tTtfflll...', '...tTtFflllf..', '....tffFlll...', '.....fffFll...', '.....ddfff.ff.'],
  run0: ['..............f.f.', '.tTTt.........ffff', 'tTTTTTt..fffffffkf', '.ttTTTtffFFFFfffll', '....ttfFFFFFffffl.', '......ffllllfff...', '.....ff......ff...', '....ff........ff..'],
  run1: ['..............f.f.', '..tTTt........ffff', '.tTTTTt..fffffffkf', 'tTTTTTtffFFFFfffll', '.tt..tfFFFFFffffl.', '......ffllllfff...', '.......fff.ff.....', '........ff.f......'],
};
export const squirrel = (pose = 'sit') => picture(SQUIRREL[pose], SQ, '#5e4030', '#2e1c20');
const LOOT = {
  sandwich: ['.bbbbb.', 'bbbbbbb', 'ggrrggg', 'bbbbbbb'], melon: ['g.......g', 'gwrkrrkwg', '.gwrrrwg.', '..ggggg..'],
  basket: ['..ddddddd...', '.d.......d..', 'eeeeeeeeeeee', 'mdmdmdmdmdmd', 'dmdmdmdmdmdm', 'mdmdmdmdmdmd'], hat: ['...yyyy...', '..yyyyyy..', '..rrrrrr..', 'yyyyyyyyyy'],
};
export const loot = (what) => picture(LOOT[what], { b: '#f0d49a', g: '#6ab04a', r: '#e84a4a', w: '#fbf6dc', k: '#2a1a20', d: '#96602e', m: '#c88a4a', e: '#e8b474', y: '#e8cc80' }, '#7a5230', '#3e2828', false);

const TK = { b: '#5a3e38', B: '#7a5444', c: '#b0683e', C: '#e0a060', w: '#f6e6c4', r: '#e8483a', h: '#8ab4d4', k: '#1e1418', o: '#f0b04a', g: '#4a7a66' };
/** A wild turkey: walking (0, 1), or 2 with her tail fanned out, very pleased with herself. */
export const turkey = (frame = 0) => picture(frame === 2 ? [
  '......wwwwwwww.........', '....wwCCCCCCCCww.......', '...wCCcbcbcbcbCCw......', '..wCcbcbcbcbcbcbCw.....', '.wCcbcbBBBBBBbcbcCw....', '.wCbcbBBBBBBBBbcbCw.hh.', 'wCcbcBBBBBBBBBBbcbChkh.', 'wCbcbBBBgBgBBBBBbcChhoo', 'wCcbBBBgBgBgBBBBBbCrr..', '.wCbBBBBBBBBBBBBBBwr...', '..wwbBBBBBBBBBBBbw.....', '.....bbBBBBBBbbb.......', '........o...o..........', '.......oo..oo..........',
] : ['...............hh...', '...............hkh..', '..............hhhoo.', '..............hrr...', 'cC....bBBBBb..hr....', 'cCcbbBBgBgBBBbbB....', 'wcCbBBgBgBgBBBBB....', '.wcbbBBBBBBBBBb.....', '....bbbBBBBbbb......', frame ? '......o.....o.......' : '........o.o.........', frame ? '.....o.......o......' : '........o.o.........', frame ? '....oo.......oo.....' : '.......oo.oo........'], TK, '#3e2a2a', '#1e1418');
export const poult = (frame = 0) => picture(['....yyy.', '...yyyky', '...yyyyoo', '.yyyyyy.', 'yYYYYyy.', '.yYYYy..', frame ? '..o..o..' : '...oo...'], { y: '#e8c47c', Y: '#b8884e', k: '#1e1418', o: '#f0a04a' }, '#6a4a34', '#3a2624');

// ---------- the bones get up ----------

/**
 * A raptor's skeleton dancing, facing east: 52 x 46, its feet on row 43. beat 0..3: knees, tail,
 * arms and jaw all go with it.
 */
export function skeleton(beat = 0) {
  const W = [ZN.bone[3], ZN.bone[2], ZN.bone[1]];
  return sheet(52, 46, (px) => {
    px(9, 43, 'rgba(60,30,50,0.35)', 32, 1); px(7, 44, 'rgba(60,30,50,0.35)', 36, 1); px(10, 45, 'rgba(60,30,50,0.35)', 30, 1);
    zspr(px, 0, 0, 52, 46, (b) => {
      const up = beat % 2 ? 0 : 2; const side = beat < 2 ? 1 : -1;
      const bone = (x0, y0, x1, y1, fat = 2) => line(x0, y0, x1, y1, (x, y) => { for (let k = 0; k < fat; k += 1) b.set(x, y + k, k === 0 ? W[0] : W[2], 'bone'); });
      const knob = (x, y) => { b.rect(x - 1, y - 1, 3, 3, W[1], 'bone'); b.set(x - 1, y - 1, W[0], 'bone'); };
      const hip = [22, 23 + up]; const neck = [33, 17 + up]; const head = [37, 6 + up + (side > 0 ? 0 : 2)];
      // the tail, a string of knobs that swings
      for (let k = 0; k < 9; k += 1) { const t = k / 8; const x = hip[0] - 3 - t * 17; const y = hip[1] - 1 + Math.sin(t * 3 + (side > 0 ? 0 : 2.4)) * 5 * t - t * 5; b.rect(Math.round(x), Math.round(y), 2, k < 5 ? 3 : 2, k % 2 ? W[1] : W[0], 'bone'); }
      // spine, ribs, neck
      bone(hip[0], hip[1], neck[0], neck[1], 3);
      for (let k = 0; k < 5; k += 1) { const x = hip[0] + 2 + k * 2.4; const y = hip[1] - k * 1.1; bone(x, y + 2, x + 1.5, y + 8 - Math.abs(k - 2), 1); }
      for (let k = 0; k <= 4; k += 1) { const t = k / 4; b.rect(Math.round(neck[0] + (head[0] - neck[0]) * t), Math.round(neck[1] + (head[1] + 4 - neck[1]) * t), 2, 2, W[k % 2], 'bone'); }
      // the skull: a long snout, a big eye hole, teeth, the jaw clacking
      art(b, ['..wwwww....', '.wwkkwwwww.', 'wwwkkwwwkww', 'wwwwwwwwwww', '.w.w.w.w.ww'], { w: W[0], k: '#4a2a3a' }, head[0] - 1, head[1]);
      const jaw = beat % 2 ? 2 : 0; for (let x = 1; x < 9; x += 1) b.rect(head[0] + x, head[1] + 5 + Math.round(jaw * (x / 8)) + (jaw ? 1 : 0), 1, 1, W[1], 'bone');
      // arms up, claws waving
      const hand = [neck[0] + 9, neck[1] + (side > 0 ? -1 : 7)]; bone(neck[0], neck[1] + 4, neck[0] + 5, neck[1] + 8, 1); bone(neck[0] + 5, neck[1] + 8, hand[0], hand[1], 1); b.set(hand[0] + 1, hand[1] - 1, W[0], 'bone'); b.set(hand[0] + 1, hand[1] + 1, W[0], 'bone');
      // legs: one down, one kicking
      const leg = (foot, knee) => { bone(hip[0], hip[1] + 2, knee[0], knee[1], 2); knob(knee[0], knee[1]); bone(knee[0], knee[1], foot[0], foot[1], 2); b.rect(foot[0], foot[1] + 1, 6, 2, W[1], 'bone'); b.set(foot[0] + 6, foot[1], W[0], 'bone'); };
      if (side > 0) { leg([19, 40], [27, 32 + up]); leg([32, 34 + up], [30, 29 + up]); } else { leg([24, 40], [29, 32 + up]); leg([9, 36 + up], [17, 31 + up]); }
    }, { pad: 2, outline: () => '#4a2a3a' });
  });
}
/** A goblin rock up and about, eyes open and mouth wide (the secret show's conga line): 20 x h + 6. */
export const wokenGoblin = (h, seed, mouth = 0) => sheet(20, h + 6, (px) => {
  goblinF(px, 2, 2, h, seed);
  const y = 2 + Math.round(h * 0.2);
  for (const x of [5, 10]) { px(x, y, '#2c1428', 5, 5); px(x + 1, y + 1, '#fff6d8', 3, 3); px(x + 2, y + 1, '#2c1428', 1, 2); }
  px(8, y + 6, '#2c1428', 5, 2 + mouth); if (mouth) px(9, y + 7, '#ff7a9a', 3, 1);
});
