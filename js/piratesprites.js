// The small pictures of Buccaneer Bay's living things (piratelife.js): the loot, the jokes buried in the
// sand, the parrot, the cook, the castaway and his boat, Bony Tony put together wrong, and the round
// view through the spyglass. The ship, the crab crew and Tony himself are the show's (krakenart.js).

import { grid, mix, bayer, clamp } from './pixelkit.js';
import { sheet } from './keyssprites.js';
import { keep, tony, crab, INK } from './krakenart.js';
import { PR } from './pirateart.js';

const C = {
  k: INK, w: '#fffaf0', W: '#e6dcd0', s: PR.iron[4], S: PR.iron[3], i: PR.iron[2], I: PR.iron[1], g: PR.gold[2], G: PR.gold[3], y: PR.gold[4], o: PR.gold[1],
  t: PR.tar[5], T: PR.tar[3], h: PR.tar[6], H: PR.tar[7], r: PR.red[3], R: PR.red[2], p: PR.red[4], b: PR.bone[4], B: PR.bone[2], n: '#2a2342', N: '#443c6e', l: '#7ed05a', L: '#3d8a4c', c: '#4ab8c8', C: '#2a7a98', m: '#c98a5a', M: '#8a5a44', f: '#f8c8a0', F: '#d89878', v: '#a8b0ba', V: '#7a8290', e: '#ffb8c8', a: '#fff0a0', A: '#e6c18e', x: '#5a3a34',
};
const pic = (key, rows, edge = INK, pal = C) => keep(`pirate|${key}`, () => sheet(Math.max(...rows.map((q) => q.length)) + 2, rows.length + 2, (b) => grid((x, y, c) => b.set(x, y, c, 'a'), 0, 0, rows, pal), { a: edge }));

const LOOT = {
  doubloon: ['..gggg..', '.gGGyGg.', 'gGyoGGGg', 'gGoooGGo', 'gGGoyGGo', 'gGGooGGo', '.gGGGGo.', '..oooo..'],
  spyglass: ['.........GG', '.......GtGg', '.....htTtg.', '...GgtTT...', '.hhGgT.....', 'hHtTg......', 'ctTT.......', '.cT........'],
  biscuit: ['..AAAAAA..', '.AaaaaaAm.', 'AakaakaaAm', 'AaaaaaaaAm', 'AakaakaaAm', '.AaaaaaAm.', '..mmmmmm..'],
  compass: ['...GG....', '..gGGg...', '.gwwwwg..', 'gwwrwwwo.', 'gwwrrwwo.', 'gwwCwwwo.', 'gwCwwwwo.', '.gwwwwo..', '..oooo...'],
  flag: ['T........', 'TnnnnnnN.', 'TnwwwnnnN', 'TnkwknnnN', 'TnwwwnnN.', 'TnnwnnnN.', 'Tnnnnnn..', 'T........', 'T........'],
  hook: ['..ssss...', '.sS..sS..', '.S....sS.', '......sS.', '.....sS..', '....sS...', '...gGg...', '...tTt...', '..ttTTt..', '..tTTTt..'],
  hammock: ['x............x', 'xw..........wx', '.wrr......rrw.', '..wwrrrrrrww..', '..rrwwwwwwrr..', '...wrrrrrrw...'],
  leg: ['.hhhhh.', '.tHtTT.', '..tTT..', '..hTT..', '.hHtTT.', '..tTT..', '..tTT..', '..hTT..', '..tTT..', '..ttT..'],
  map: ['AaaaaaaaaA', '.aLlaaaaa.', '.allaaraa.', '.aamaaaaa.', '.aaammarar', '.aaaaamraa', '.aaaaararA', 'AaaaaaaaaA'],
  socks: ['.rr...rr..', '.ww...ww..', '.rr...rr..', '.ww...ww..', '.rrr..rrr.', '.wwww.wwww', '..rrr..rrr'],
  beard: ['nn......nn', 'nNn....nNn', 'nNNnnnnNNn', 'nnNNnnNNnn', '.nnNNNNnn.', '.nnnNNnnn.', '..nnnnnn..', '...nNnn...', '....nn....'],
  tooth: ['.GG.GGg.', 'GyyGGGGo', 'GyGGGGgo', 'GGGGGGgo', '.GGGGgo.', '.Gg.Ggo.', '.Gg..go.', '..g..o..'],
  patch: ['kk......kk', '..kk..kk..', '...nnnn...', '..nNNnnn..', '..nNnnnn..', '..nnnnnn..', '...nnnn...'],
  hat: ['.....nnnnnn.....', '...nnNNNNNnnn...', '..nNNNwwwNNnnn..', '.nNNNwkwkwNnnnn.', 'nnNNNNwwwNNnnnnn', 'nNNGGGGGGGGGgnnn', 'GGGg.nnnnnn.gGGg'],
  gold: ['......GG......', '....GGyGGg....', '..GGyGGGyGGo..', '.GyGGoGGGGoGo.', 'GGGoGGGyGGGGGo', 'oGGGGoGGGoGGoo'],
};
/** A piece of loot, about 10 pixels across; 'gold': a heap of doubloons. */
export const lootPic = (id) => pic(`loot|${id}`, LOOT[id] || LOOT.gold);

const THINGS = {
  shovel: ['.TTT.', '..t..', '..t..', '..t..', '..t..', '..t..', '.sSi.', 'ssSii', 'ssSii', '.sSi.', '..S..'],
  boot: ['..tttTT', '..thTTT', '..tTTTT', '..ttTTT', '.tthTTT', 'tthtTTT', 'thttTTT', 'xxxxxxx', 'xxx..xx'],
  foot: ['..bB...', '..bB...', '..bbB..', '.bbbbB.', 'b.b.bBb', 'B.B.B.B'],
  mole0: ['...VVVVV...', '..VvvvvvV..', '.VvkkvvwvV.', '.VkkkkvkvV.', '.VvkkeevvV.', '.VVveeevVV.', 'eVVVwwVVVVe', 'eeVVVVVVVee'],
  mole1: ['e..VVVVV..e', 'eeVvvvvvVee', '.VvkkvvwvV.', '.VkkkkvkvV.', '.VvkkeevvV.', '.VVveeevVV.', '..VVkkVVVV.', '..VVVVVVVV.'],
  thumb: ['..bBbB...', '..bBbB...', '..bbBB...', '.bbbbbBB.', '.bBBBBbB.', '.bbbbbBB.', '.bBBBBbB.', '..bbbBB..', '..bB.....', '..bB.....', '..bB.....'],
  tin: ['.sssSSi.', 'GGGGGGGo', 'GkkGkGko', 'GkGGkGko', 'GkkGkGko', 'GGGGGGGo', '.SSSiii.'],
  snake: ['.llll..', 'lwklwkL', 'llllllL', '.lrrlL.', '..lrL..', '...r...'],
  nope: ['HhhhhhhhhhT', 'hhrhhhhhrhT', 'hhhrhhhrhhT', 'hhhhrhrhhhT', 'hhkkkkkkkhT', 'hhhhrhrhhhT', 'hhhrhhhrhhT', 'hhrhhhhhrhT', 'TTTTTTTTTTT', '....tT.....', '....tT.....', '....tT.....'],
  fish: ['..cc....c', '.cwcccCcc', 'cckccccC.', 'cccccCcCc', '..CCC...c'],
  chest: ['..hhhhhhhhhhhh..', '.hHHHHHHHHHHtth.', 'hHtttGttttGttTTh', 'gGGGGGGGGGGGGGgo', 'htttttyGttttttTT', 'htTttGGggtttTtTT', 'htttttGgttttttTT', 'gGGGGGGGGGGGGGgo'],
  open: ['..TTTTTTTTTTTT..', '.TxxxxxxxxxxxxT.', 'TxxxxxxxxxxxxxxT', 'gGGGGGGGGGGGGGgo', 'TyGGyGGGyGGyGGGT', 'htttttyGttttttTT', 'htTttGGggtttTtTT', 'htttttGgttttttTT', 'gGGGGGGGGGGGGGgo'],
  chest2: ['..hhhhhhh..', '.hHHHHHHtT.', 'gGGGGGGGGgo', 'htttyGttTTT', 'htttGgttTTT', 'gGGGGGGGGgo'],
  chest3: ['.hhhhh.', 'gGGGGgo', 'httGtTT', 'gGGGGgo'],
  pea: ['.ll.', 'llLL', '.LL.'],
  pants: ['rrrrrrrrrrr', 'wwwwwwwwwww', 'wkkwwwwwkkw', 'wkkwwkkwkkw', 'wwwwwkkwwww', 'wwwww.wwwww', 'wkkww.wwkkw', 'wwwww.wwwww', 'eeeee.eeeee'],
  coconut: ['.xx.', 'xmMx', 'xMMx', '.xx.'],
  spoon: ['.tt.', 'thht', 'thTt', '.tT.', '..T.', '..T.', '..T.', '..T.', '..T.'],
  bubble: ['.www.', 'w...w', 'w.w.w', 'w...w', '.www.'],
  bone: ['bB...bB', 'bbbbbbB', 'BB...BB'],
};
export const thing = (id) => pic(`thing|${id}`, THINGS[id]);

const PARROT = {
  sit0: ['....rrrr...', '...rrrrrr..', '..Gwkwrrrr.', '.GGwwwrrrr.', '.G.rrrrrLrr', '...rrrrLLLr', '...rrrLLGLr', '...rrrLGGCr', '....rrrGCC.', '.....RRrCC.', '....o.oRCC.', '........RC.', '........RR.', '.........R.'],
  sit1: ['....rrrr...', '...rrrrrr..', '..Gwkwrrrr.', '.GGwwwrrrr.', '...rrrrrLrr', '.GGrrrrLLLr', '...rrrLLGLr', '...rrrLGGCr', '....rrrGCC.', '.....RRrCC.', '....o.oRCC.', '........RC.', '........RR.', '.........R.'],
  fly0: ['..........CC...', '.........CCGL..', '........CGGLL..', '...rrr.CGLLr...', '..rrrrrLLrr....', '.Gwkwrrrrrrr...', 'GGwwrrrrrrrrRR.', '.G.rrrrrrRRRRCC', '....RRRRR...RRC'],
  fly1: ['...rrr.........', '..rrrrrrr......', '.Gwkwrrrrrrr...', 'GGwwrrLLrrrrRR.', '.G.rrrLLGrRRRCC', '....RRLGGGC.RRC', '.......LGGCC...', '........GCCC...', '.........CC....'],
};
/** The parrot, looking left: 'sit0', 'sit1' (beak open), 'fly0', 'fly1'. */
export const parrot = (pose) => pic(`parrot|${pose}`, PARROT[pose], '#4a0a22');

const FOLK = {
  // the castaway behind his newspaper, and looking over it
  read0: ['..AAAAAAA..', '.AaaaaaaaA.', 'AAAAAAAAAAA', '...ffffff..', '.wwwwwwwww.', '.wkkkwkkkw.', '.wwwwwwwww.', 'fwkkkwkkwwf', 'fwwwwwwwwwf', '.wkkwwkkkw.', '.wwwwwwwww.', '..CCC..CCC.', '..fff..fff.'],
  read1: ['..AAAAAAA..', '.AaaaaaaaA.', 'AAAAAAAAAAA', '..fwkfwkf..', '..ffffffff.', '..MMMMMMMM.', '...MMMMMM..', 'fwwwwwwwwwf', 'fwkkkwkkwwf', '.wwwwwwwww.', '.wkkwwkkkw.', '..CCC..CCC.', '..fff..fff.'],
  // the sleeping pirate, for over the hammock
  nap: ['..................', '.rrr..............', 'rrwrr.............', 'rrrrrff...........', '.kfkff..bbbbbb.kk.', '.fffMMcwcwcwcwctTT', '..MMMMwcwcwcwcwtTT'],
  // the castaway in his rowboat, oars out
  row0: ['.....AAAAA.............', '....AAAAAAA............', '.....fkfk..............', '.....fMMMM.............', '....wCwMM..............', '....fffffTTT...........', '...wCwCw....TT.........', 'hhhhhhhhhhhhhhTThhhhhhh', '.tttHtttttttttttTTttTT.', '..tttttttttttttttTTTT..', '...TTTTTTTTTTTTTTTTT...'],
  row1: ['...AAAAA...............', '..AAAAAAA..............', '...fkfk................', '...fMMMM...............', '...wCwMM...............', '...fffffff.............', '...wCwCw..TT...........', 'hhhhhhhhhhhhTThhhhhhhhh', '.tttHttttttttTTtttttTT.', '..ttttttttttttTTTTTTT..', '...TTTTTTTTTTTTTTTTT...'],
};
export const folk = (id) => pic(`folk|${id}`, FOLK[id]);
/** The cook: one of the crab crew under a tall white hat. */
export const cook = (pose) => keep(`pirate|cook|${pose}`, () => {
  const c = crab(pose, 0); const o = document.createElement('canvas'); o.width = c.width; o.height = c.height + 6; const g = o.getContext('2d'); g.drawImage(c, 0, 6);
  const hat = pic('chef', ['.wwwwww.', 'wwwWwwWw', 'wwwWwwWw', '.wwwwWw.', '.wwwwWw.', '.WWWWWW.']); g.drawImage(hat, Math.round(c.width / 2 - hat.width / 2), 0); return o;
});

// ---------- Bony Tony, wrong ----------

const cut = (key, y0, y1) => keep(`tonybit|${key}`, () => { const t = tony('stand'); const c = document.createElement('canvas'); c.width = t.width; c.height = y1 - y0; c.getContext('2d').drawImage(t, 0, -y0); return c; });
const HEAD = () => cut('head', 0, 22); const CHEST = () => cut('chest', 22, 36); const LEGS = () => cut('legs', 36, 48);
/** The ways he puts himself back together: pieces from the top down, each [piece, flipped left-right, upside down, dx, dy]. */
const WRONG = {
  backward: [['head', 1, 0], ['chest', 0, 0], ['legs', 0, 0]],
  headless: [['chest', 0, 0], ['legs', 0, 0], ['head', 0, 0, 15, -30]],
  upside: [['legs', 0, 1], ['chest', 0, 1], ['head', 0, 1]],
  legsup: [['legs', 0, 1], ['head', 0, 0], ['chest', 0, 0]],
  short: [['head', 0, 0], ['legs', 0, 0]],
  tall: [['head', 0, 0], ['chest', 0, 0], ['legs', 0, 0], ['legs', 1, 0]],
  twochest: [['head', 0, 0], ['chest', 0, 0], ['chest', 0, 1], ['legs', 0, 0]],
  headlast: [['chest', 0, 0], ['head', 0, 0], ['legs', 0, 0]],
};
export const WRONGS = Object.keys(WRONG);
const PIECES = { head: HEAD, chest: CHEST, legs: LEGS };
/** Tony built one of those ways; his feet (or whatever is lowest) are on the last row. */
export const tonyWrong = (way) => keep(`pirate|wrong|${way}`, () => {
  const parts = WRONG[way].map(([n, fx, fy, dx = 0, dy = 0]) => ({ im: PIECES[n](), fx, fy, dx, dy, side: dx !== 0 })); const h = parts.filter((q) => !q.side).reduce((n, q) => n + q.im.height, 0);
  const c = document.createElement('canvas'); c.width = 64; c.height = h; const g = c.getContext('2d'); let y = 0;
  for (const q of parts) { const Y = q.side ? h + q.dy : y; g.save(); g.translate(32 + q.dx, Y + q.im.height / 2); g.scale(q.fx ? -1 : 1, q.fy ? -1 : 1); g.drawImage(q.im, -Math.round(q.im.width / 2), -q.im.height / 2); g.restore(); if (!q.side) y += q.im.height; }
  return c;
});
/** His bits, for when he falls apart. */
export const tonyBits = () => [HEAD(), CHEST(), LEGS(), thing('bone'), thing('bone'), thing('foot')];

// ---------- through the spyglass ----------

const SEA = PR.sea;
const VIEW = {
  deck: ['......kk.....', '..o.........o', '.oo.eeeeee.oo', '..ooooooooo..', '...oRoRoRo...', 'ww.w..w..w.ww', '.w.w.....w.w.', '..wwwwwwwww..'],
  sailor: ['..kkk......', '..fff......', '.wCwCwff...', 'hhhhhhhhhhh', '.ttttttttT.', '..tTTTTTT..'],
  manatee: ['....llLLll....', '..llLllLLllL..', '..lVVVVVVVlL..', '.lVVkVVVkVVlL.', '.lVVVVVVVVVlL.', '.lVVvkvkvVVlL.', '..LVVvvvVVVL..', '...VVVVVVVV...', '..iiiiiiiiiii.', '.iIIiiIIIiiIIi'],
  rock: ['...iiii....', '.iiiIIiii..', 'iiIIIiIIIii'],
  mate: ['...rrrrr...', '..rrrrrrr..', '...fkfkf.ff', '...fffff.f.', '...MMMM.wf.', '..wCwCwwC..', '..wCwCwC...', 'tttttttttt.', '.TTTTTTTT..'],
};
/** One of the six sights, in a round of 2R pixels across: a canvas. t: seconds. */
export function sight(ctx, cx, cy, R, n, t, ghostPic) {
  const X = Math.round(cx); const Y = Math.round(cy); const night = n === 5;
  for (let y = -R - 3; y <= R + 3; y += 1) for (let x = -R - 3; x <= R + 3; x += 1) {
    const d = Math.hypot(x, y); if (d > R + 2.6) continue;
    if (d > R) { ctx.fillStyle = d > R + 1.8 ? INK : x + y < -R * 0.5 ? PR.gold[4] : x + y > R * 0.7 ? PR.gold[1] : PR.gold[2]; ctx.fillRect(X + x, Y + y, 1, 1); continue; }
    const sky = y < -2; const q = sky ? clamp(Math.round(2.4 - (y + R) / R * 1.6 + (bayer(x + 99, y + 99) - 0.5)), 0, 3) : clamp(Math.round(5 - (y / R) * 2.6 + (bayer(x + 99, y + 99) - 0.5) + (Math.sin(x * 0.5 + y * 2 + t * 2) > 0.93 ? 2 : 0)), 1, 7);
    ctx.fillStyle = sky ? ['#fff0d8', '#d4eef4', '#a8dcf0', '#80c8e8'][q] : night ? mix(SEA[q], '#142a58', 0.35) : SEA[q]; ctx.fillRect(X + x, Y + y, 1, 1);
  }
  ctx.save(); ctx.beginPath(); ctx.arc(X + 0.5, Y + 0.5, R, 0, 7); ctx.clip();
  const put = (im, x, y, flip) => { ctx.save(); ctx.translate(X + Math.round(x), Y + Math.round(y)); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, -Math.round(im.width / 2), -im.height); ctx.restore(); };
  const v = (id) => pic(`view|${id}`, VIEW[id]); const bob = Math.round(Math.sin(t * 2.4)); let caption = ''; const words = (text) => { caption = text; };
  if (n === 0) { // the castaway fishing: a boot
    ctx.fillStyle = PR.sand[4]; ctx.fillRect(X - 26, Y + 4, 30, 5); ctx.fillStyle = PR.sand[5]; ctx.fillRect(X - 23, Y + 2, 24, 3); put(folk('read1'), -12, 5); const up = Math.max(0, Math.sin(t * 1.3)) * 14; ctx.fillStyle = '#ffffff'; ctx.fillRect(X - 4, Y - 14, 18, 1); ctx.fillRect(X + 14, Y - 14, 1, Math.round(28 - up)); put(thing('boot'), 15, 24 - up);
  } else if (n === 1) { // a whale with a crab in a deck chair on its back
    for (let y = -9; y <= 9; y += 1) { const w = Math.round(Math.sqrt(Math.max(0, 1 - (y / 9) ** 2)) * 25); ctx.fillStyle = y < -3 ? '#6a7ec0' : y < 3 ? '#4a5ca4' : '#3a4a8a'; if (y < 6) ctx.fillRect(X - w, Y + 6 + y + bob, w * 2, 1); } ctx.fillStyle = INK; ctx.fillRect(X - 17, Y + 5 + bob, 2, 2); put(v('deck'), 7, -2 + bob);
    const h = 8 + Math.abs(Math.sin(t * 3)) * 12; ctx.fillStyle = '#ffffff'; for (let j = 0; j < h; j += 1) { ctx.fillRect(X - 12, Y - 4 - j + bob, 2, 1); if (j > h - 5) ctx.fillRect(X - 12 - (j - h + 6) * 2, Y - 4 - Math.round(h) + (j - Math.round(h) + 6), 1 + (j % 2), 1); } for (const s of [-6, 6]) ctx.fillRect(X - 11 + s, Y - 2 - Math.round(h) + 4, 2, 3);
  } else if (n === 2) { // a sailor in love; she turns round
    put(v('sailor'), -17, 14 + bob, true); const turned = t % 7 > 3.4; if (turned) put(v('manatee'), 14, 13); else { put(v('rock'), 14, 13); ctx.fillStyle = PR.leaf[3]; ctx.fillRect(X + 9, Y - 7, 11, 16); ctx.fillStyle = PR.leaf[5]; for (const i of [10, 13, 17]) ctx.fillRect(X + i, Y - 5, 1, 13); }
    for (let i = 0; i < 3; i += 1) { const u = (t * 0.4 + i / 3) % 1; ctx.fillStyle = `rgba(255,90,130,${1 - u})`; const hx = X - 10 + Math.round(u * 16); const hy = Y - 4 - Math.round(Math.sin(u * 3) * 8); ctx.fillRect(hx, hy, 2, 2); ctx.fillRect(hx + 3, hy, 2, 2); ctx.fillRect(hx, hy + 2, 5, 1); ctx.fillRect(hx + 1, hy + 3, 3, 1); } if (turned) words('Mooo.');
  } else if (n === 3) { // the ghosts are drying on the line
    ctx.fillStyle = PR.tar[4]; ctx.fillRect(X - 25, Y - 18, 2, 30); ctx.fillRect(X + 23, Y - 18, 2, 30); ctx.fillStyle = '#ffffff'; for (let x = -23; x < 23; x += 1) ctx.fillRect(X + x, Y - 16 + Math.round((1 - (x / 23) ** 2) * 3), 1, 1);
    [-15, 1, 16].forEach((x, i) => { ctx.save(); ctx.translate(X + x, Y - 14 + (i === 1 ? 1 : 0)); ctx.transform(1, 0, Math.sin(t * 2 + i) * 0.16, 1, 0, 0); ctx.scale(0.5, 0.5); if (ghostPic) ctx.drawImage(ghostPic, -15, 0); ctx.restore(); }); words('We are laundry.');
  } else if (n === 4) { // another lookout is looking at us
    put(v('mate'), 0, 14 + bob); ctx.fillStyle = PR.tar[4]; ctx.fillRect(X - 2, Y + 14, 4, 20); const wave = Math.floor(t * 4) % 2; put(lootPic('spyglass'), -9, 0 + bob); ctx.fillStyle = '#ffffff'; ctx.fillRect(X + 11 + wave * 2, Y - 13, 1, 3); words('I see YOU!');
  } else { // flat sea: one huge eye
    const o = clamp(Math.sin((t % 6) / 6 * Math.PI) * 1.6 - 0.4, 0, 1); for (let y = -11; y <= 11; y += 1) { const w = Math.sqrt(Math.max(0, 1 - (y / 11) ** 2)) * 20; if (Math.abs(y) > 10 * o) continue; for (let x = -Math.round(w); x <= w; x += 1) { const i = Math.hypot(x, y); ctx.fillStyle = Math.abs(x) < 3 && i < 9 ? '#10081e' : i < 9 ? (i < 6 ? '#ffd84a' : '#e08a2a') : '#c8e8d8'; ctx.globalAlpha = 0.86; ctx.fillRect(X + x, Y + 11 + y, 1, 1); } } ctx.globalAlpha = 1; const u = (t % 6) / 6; if (u > 0.7) put(thing('bubble'), 0, 8 - (u - 0.7) * 60);
  }
  ctx.restore();
  if (caption) { ctx.font = '10px "Jersey 10", monospace'; const w = Math.ceil(ctx.measureText(caption).width) + 8; const bx = X - (w >> 1); const by = Y + R + 6; ctx.fillStyle = '#2c2140'; ctx.fillRect(bx - 1, by - 1, w + 2, 14); ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx, by, w, 12); ctx.fillStyle = '#2c2140'; ctx.fillText(caption, bx + 4, by + 9); }
}
