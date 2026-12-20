// Pixel icons for the kid's top bar, its Status, Menu and Today pop-ups and the shop (third art
// review, step 5), in place of the device's own emoji. Drawn like the maps, treasure and props:
// a few hue-shifted tones lit from the upper left, one clear light, and an edge in a deep shade
// of each part's own color (propart.js deepOf), so they read on the cream plates, on white and on
// the dark family pill alike.
//
// Each icon is a small letter grid (most are 8 x 8, so 10 x 10 with their edge); icon(name)
// returns its markup: an inline SVG of whole art pixels (shape-rendering crispEdges). The CSS
// gives every place an icon sits a whole number of screen pixels per art pixel (--ip), so an icon
// is never resampled: see the pixel icons block in css/hud.css.

import { deepOf } from './propart.js';

// pal: letter -> color, or [color, 'bare'] for a part with no edge round it (a tire, a confetti
// speck, a ray). '.' is see-through and takes the edge of whatever it touches; '_' is see-through
// and never takes an edge (the hole in a padlock's shackle).
const BARE = 'bare';

const GOLD = { w: '#fff6c2', W: '#ffe680', Y: '#fcc632', G: '#e6a21c', d: '#bf8216', D: '#8a5812' };
const SKIN = { H: '#ffcf9e', h: '#f0a878' };

const ICONS = {
  // ---------- the top bar ----------
  coin: {
    rows: [
      '..WWWW..',
      '.WwwWWY.',
      'WwWYYYYG',
      'WWYGwYGd',
      'WYYGwYGd',
      'YYYYYGGd',
      '.YGGGGd.',
      '..dddd..',
    ],
    pal: GOLD,
  },
  gem: {
    rows: [
      '........',
      '.LWWLAB.',
      'LWLLAABC',
      'ABAABBCD',
      '.ALABCD.',
      '..LABD..',
      '...AC...',
      '........',
    ],
    pal: { W: '#ffffff', L: '#c8f0ff', A: '#8fd4ff', B: '#4aa8f0', C: '#2a78d6', D: '#1c56b0' },
  },
  flame: {
    rows: [
      '...R....',
      '...RR...',
      '..RROR..',
      '.RROOR.R',
      '.ROOYORR',
      'ROOYYOOR',
      'ROYYWYOr',
      '.rYYYYr.',
    ],
    pal: { R: '#ee4a22', r: '#c0301c', O: '#ff8c1e', Y: '#ffd23a', W: '#fff6c2' },
  },
  // a streak of 0: the same flame gone cold and grey (it was the emoji greyed by a CSS filter)
  'flame-cold': {
    rows: [
      '...R....',
      '...RR...',
      '..RROR..',
      '.RROOR.R',
      '.ROOYORR',
      'ROOYYOOR',
      'ROYYWYOr',
      '.rYYYYr.',
    ],
    pal: { R: '#8490ac', r: '#6c7792', O: '#a4aec6', Y: '#c8d0e0', W: '#e8edf5' },
  },
  shirt: {
    rows: [
      '.LA..AB.',
      'LLAccABB',
      'LAAAAABB',
      '.LAAAAB.',
      '.LAAAAB.',
      '.LAAAAB.',
      '.LAAAAB.',
      '.AAABBB.',
    ],
    pal: { L: '#a8dcff', A: '#5ab0f0', B: '#3a86d0', c: '#245c9e' },
  },
  // the Shop while it is shut: the shirt in greys (it was the emoji under a CSS filter)
  'shirt-shut': {
    rows: [
      '.LA..AB.',
      'LLAccABB',
      'LAAAAABB',
      '.LAAAAB.',
      '.LAAAAB.',
      '.LAAAAB.',
      '.LAAAAB.',
      '.AAABBB.',
    ],
    pal: { L: '#dfe2ea', A: '#bcc1d0', B: '#9ca2b6', c: '#767c92' },
  },
  // a padlock: a square body (flat bottom, its corners rounded only by the edge), a keyhole, and a
  // shackle whose hole shows what is behind it ('_')
  lock: {
    rows: [
      '..ssss..',
      '.s____S.',
      '.s____S.',
      'WWWWWWWd',
      'WYYkkYGd',
      'WYYkkYGd',
      'WYYYkYGd',
      'YGGGGGGd',
    ],
    pal: { ...GOLD, s: '#c8cee4', S: '#8a90ac', k: '#6a3c0c' },
  },
  // the same padlock smaller: in small lines, and on the Shop button's corner on a tablet
  'lock-s': {
    rows: [
      '.ssss.',
      's____S',
      's____S',
      'WWWWWd',
      'WYkkGd',
      'WYYkGd',
      'YGGGGd',
    ],
    pal: { ...GOLD, s: '#c8cee4', S: '#8a90ac', k: '#6a3c0c' },
  },
  // two grown-ups and a child, heads and shoulders: round heads in skin tones, kept apart from the
  // bodies by a neck gap (the edge goes in it), three body colors; the child stands in front
  family: {
    rows: [
      '.nnn..mmm.',
      '.HHH..HHHm',
      '.HHh..HHhm',
      '....oo....',
      'bBBkHHkRRr',
      'bBBkHhkRRr',
      'bBBYYYyRRr',
      'bBBYYyyRRr',
    ],
    pal: { ...SKIN, n: '#5a3a2a', m: '#b0482c', o: '#e8a030', k: '#3a2a48', b: '#7cc0ff', B: '#3a7ad6', R: '#f45f84', r: '#c43a62', Y: '#8ce06a', y: '#4fae48' },
  },
  party: {
    rows: [
      '...p..y.',
      '.....b..',
      '....W..g',
      '...RGW..',
      '..GRRGW.',
      '.RGGRR.v',
      'GRRG....',
      'GG......',
    ],
    pal: { G: '#ffc83a', R: '#ec3c48', W: '#fff0c8', p: ['#ff4f9e', BARE], y: ['#ffe14a', BARE], b: ['#3aa8ff', BARE], g: ['#4ccf62', BARE], v: ['#b066ff', BARE] },
  },
  scroll: {
    rows: [
      'WLLLLLLD',
      'DDDDDDDd',
      '.PPPPPp.',
      '.PiiiPp.',
      '.PPPPPp.',
      '.PiiPPp.',
      'WLLLLLLD',
      'DDDDDDDd',
    ],
    pal: { W: '#fff6d8', L: '#f2d698', D: '#cc9c5c', d: '#a8783e', P: '#fff4d6', p: '#ecd6a4', i: '#b89060' },
  },
  // the Today button's waiting badge (small: it sits in a badge 20 pixels high)
  hourglass: {
    rows: [
      'WBBBD',
      'gSSSg',
      '.gSg.',
      '.gsg.',
      'gsSSg',
      'WBBBD',
    ],
    pal: { W: '#d8a070', B: '#a8683a', D: '#7a4428', g: '#d4f0ff', S: '#ffd86a', s: '#fff0b8' },
  },
  cross: {
    rows: [
      'X......X',
      'XX....XX',
      '.XX..XX.',
      '..XXXX..',
      '..XXXX..',
      '.XX..XX.',
      'XX....XX',
      'X......X',
    ],
    pal: { X: ['#2a1838', BARE] },
  },

  // ---------- Status ----------
  star: {
    rows: [
      '...wY...',
      '...WY...',
      'YWWWYYYG',
      '.YWYYYG.',
      '..YYYG..',
      '.YYYGGG.',
      '.YG..GD.',
      'YG....GD',
    ],
    pal: GOLD,
  },
  // a box of the exercise week not reached yet: the star (and the shield) faded
  'star-off': {
    rows: [
      '...wY...',
      '...WY...',
      'YWWWYYYG',
      '.YWYYYG.',
      '..YYYG..',
      '.YYYGGG.',
      '.YG..GD.',
      'YG....GD',
    ],
    pal: { w: '#fbf8ee', W: '#f0eadb', Y: '#ded6c0', G: '#c9bfa4', D: '#aca286' },
  },
  trophy: {
    rows: [
      '.wWYYYG.',
      'YWYYYYGd',
      'Y.WYYG.d',
      '.YYYYGd.',
      '..YYGd..',
      '...YG...',
      '..PPPp..',
      '.PPPPpp.',
    ],
    pal: { ...GOLD, P: '#9a5a36', p: '#6e3c2a' },
  },
  plan: {
    rows: [
      '.......e',
      'WPPPp.ee',
      'Piiipmm.',
      'PPPPYy..',
      'PiiYy...',
      'PPtTp...',
      'PkPPp...',
      'PPPPp...',
    ],
    pal: { W: '#ffffff', P: '#f4f4fa', p: '#d4d6e8', i: '#8ab4f0', e: '#ff8aa8', m: '#b4bad4', Y: '#ffd43b', y: '#f0a020', t: '#f4cfa0', T: '#d8a070', k: '#3a3450' },
  },
  chart: {
    rows: [
      '......Bb',
      '......Bb',
      '...Gg.Bb',
      '...Gg.Bb',
      'Rr.Gg.Bb',
      'Rr.Gg.Bb',
      'Rr.Gg.Bb',
      'aaaaaaaa',
    ],
    pal: { R: '#ff7070', r: '#d63a3a', G: '#69db7c', g: '#2f9e44', B: '#74c0fc', b: '#2f80d0', a: '#9a9eb8' },
  },
  fish: {
    rows: [
      '........',
      '...F...T',
      '.LLBB.TT',
      'LkLBBBT.',
      'LwBBBDT.',
      '.wwDD.TT',
      '.......T',
      '........',
    ],
    pal: { L: '#9ad4ff', B: '#4a9ae8', D: '#2a6ac0', w: '#e0f4ff', T: '#3a80d0', F: '#3a80d0', k: '#1a2a4a' },
  },
  // two wheels (a dark tire round a light hub), one red frame, a seat and a handlebar; the tires
  // are their own outline, so the picture is drawn whole
  bike: {
    full: true,
    rows: [
      '..........',
      '..ss...hh.',
      '...R...R..',
      '...RRRRR..',
      '.kkR..Rkk.',
      'kggkRRkggk',
      'kggk..kggk',
      '.kk....kk.',
    ],
    pal: { k: ['#2c2a3e', BARE], R: ['#e03131', BARE], s: ['#6a3a2a', BARE], h: ['#5a5f78', BARE], g: ['#c8cbd8', BARE] },
  },
  // two skis side by side, leaning the same way: each a bright board with a pale stripe down its
  // lit side, a dark binding in the middle, the tip curled up at the top and the tail in shade
  // (not crossed: to a kid an X means close or wrong)
  skis: {
    full: true,
    rows: [
      '.....R...R',
      '....wR..wR',
      '...wR..wR.',
      '...wR..wR.',
      '..wR..wR..',
      '..kk..kk..',
      '.wR..wR...',
      '.wR..wR...',
      'wR..wR....',
      'rr..rr....',
    ],
    pal: { R: ['#e8401f', BARE], r: ['#a82a18', BARE], w: ['#ffb594', BARE], k: ['#2c2a3e', BARE] },
  },
  camera: {
    rows: [
      '........',
      '.hh..rr.',
      'WAAAAAAB',
      'AAkkkkAB',
      'AkgwgkAB',
      'AkggGkAB',
      'AAkkkkBB',
      '........',
    ],
    pal: { h: '#3a3e52', r: '#ff6b6b', W: '#9aa0b8', A: '#646a82', B: '#454a60', k: '#232536', g: '#4a8ae0', G: '#2a5aa8', w: '#cfefff' },
  },
  snowflake: {
    full: true,
    rows: [
      '..........',
      '.b..b..b..',
      '..b.b.b...',
      '...bwb....',
      '.bbwWwbb..',
      '...bwb....',
      '..b.b.b...',
      '.b..b..b..',
      '..........',
      '..........',
    ],
    pal: { b: ['#3a8ee6', BARE], w: ['#9ad8ff', BARE], W: ['#ffffff', BARE] },
  },
  // a day off in the week's boxes: asleep (drawn whole, thin strokes like the snowflake)
  zzz: {
    full: true,
    rows: [
      '..........',
      '......www.',
      '.......b..',
      '......bbb.',
      '.wwwww....',
      '....b.....',
      '...b......',
      '..b.......',
      '.bbbbb....',
      '..........',
    ],
    pal: { b: ['#3a8ee6', BARE], w: ['#6ab4f8', BARE] },
  },
  piano: {
    rows: [
      '........',
      'rRRRRRRd',
      'WWkWWkWW',
      'WWkWWkWW',
      'WWkWWkWW',
      'WWgWWgWW',
      'wwgwwgww',
      '........',
    ],
    pal: { r: '#b0604e', R: '#7e3e34', d: '#5a2a24', W: '#ffffff', w: '#d8dcec', g: '#b4b8cc', k: '#2a2438' },
  },
  // a dumbbell: two steel-blue weights six pixels tall, lit along their top and left, on a thin
  // pale bar whose ends show outside them
  dumbbell: {
    rows: [
      '........',
      '.LL..LL.',
      '.LA..LA.',
      'bLAbbLAb',
      '.AA..AA.',
      '.AA..AA.',
      '.AD..AD.',
      '........',
    ],
    pal: { L: '#a8ccf2', A: '#4a84cc', D: '#2f5e9e', b: '#d4d8e6' },
  },
  shield: {
    rows: [
      'LLLLLLLL',
      'LWWAAABD',
      'LWAAAABD',
      'LAAAAABD',
      '.LAAABD.',
      '.LAABBD.',
      '..LABD..',
      '...LD...',
    ],
    pal: { L: '#d4d8e6', D: '#8a90ac', W: '#8ac4ff', A: '#4a90e2', B: '#2a62b0' },
  },
  'shield-off': {
    rows: [
      'LLLLLLLL',
      'LWWAAABD',
      'LWAAAABD',
      'LAAAAABD',
      '.LAAABD.',
      '.LAABBD.',
      '..LABD..',
      '...LD...',
    ],
    pal: { L: '#eceef4', D: '#c4c8d6', W: '#e2e8f2', A: '#ccd4e2', B: '#b0bacc' },
  },
  map: {
    rows: [
      'PPPqqPPP',
      'PGGqqPPp',
      'PGgqqrPp',
      'PPrqqPxp',
      'PrPqqxPx',
      'PPPqqPxp',
      'PPPqqPPp',
      'ppppqppp',
    ],
    pal: { P: '#fbe7b0', p: '#e0c080', q: '#e8cc8c', G: '#69c06a', g: '#3e9a48', r: '#d8504a', x: '#d02a2a' },
  },
  gift: {
    rows: [
      '.YY..YY.',
      '.Y.YY.Y.',
      'LRRYYRRR',
      'rrrYYrrr',
      '.LRYYRr.',
      '.LRYYRr.',
      '.LRYYRr.',
      '.rrYyrr.',
    ],
    pal: { L: '#ff8a8a', R: '#f0505a', r: '#c02a3a', Y: '#ffd84a', y: '#e0a020' },
  },

  // ---------- the Menu ----------
  music: {
    rows: [
      '..LLLLLL',
      '..BBBBBB',
      '..B....B',
      '..B....B',
      '..B..LBB',
      'LBB.BBBB',
      'BBB..BD.',
      '.B......',
    ],
    pal: { L: '#a48cff', B: '#7048e8', D: '#4a2ab0' },
  },
  'music-off': {
    rows: [
      'x.LLLLLL',
      '.xBBBBBB',
      '..x....B',
      '..Bx...B',
      '..B.xLBB',
      'LBB.BxBB',
      'BBB..BxD',
      '.B.....x',
    ],
    pal: { L: '#c8c4d8', B: '#9a96b0', D: '#7a7690', x: ['#e03131', BARE] },
  },
  sound: {
    rows: [
      '........',
      '...C..w.',
      '..CC.w.w',
      'AACC.w.w',
      'AACC.w.w',
      '..CC.w.w',
      '...C..w.',
      '........',
    ],
    pal: { A: '#5a6078', C: '#9aa0b8', w: ['#3a86e8', BARE] },
  },
  'sound-off': {
    rows: [
      '........',
      '...C....',
      '..CC.x.x',
      'AACC..x.',
      'AACC.x.x',
      '..CC....',
      '...C....',
      '........',
    ],
    pal: { A: '#5a6078', C: '#9aa0b8', x: ['#e03131', BARE] },
  },
  swap: {
    rows: [
      '.....A..',
      '.AAAAAA.',
      'A....A..',
      'A.......',
      '.......B',
      '..B....B',
      '.BBBBBB.',
      '..B.....',
    ],
    pal: { A: '#40c057', B: '#40c057' },
  },

  // ---------- Today ----------
  sunrise: {
    rows: [
      'y..y..y.',
      '.y....y.',
      '..OYYO..',
      '.OYWYYO.',
      'OOYYYYOO',
      'BBBBBBBB',
      '.bbbbbb.',
      '..bbbb..',
    ],
    pal: { y: ['#ff922b', BARE], O: '#ff922b', Y: '#ffd43b', W: '#fff3bf', B: '#4dabf7', b: '#1c7ed6' },
  },
  sun: {
    rows: [
      '...yy...',
      '.y....y.',
      '..OYYO..',
      'yOYWYYOy',
      'yOYYYYOy',
      '..OYYO..',
      '.y....y.',
      '...yy...',
    ],
    pal: { y: ['#ff922b', BARE], O: '#ff922b', Y: '#ffd43b', W: '#fff3bf' },
  },
  moon: {
    rows: [
      '...WYY..',
      '.WYY....',
      '.WY.....',
      'WYY.....',
      'WYY.....',
      '.YYG....',
      '.YYYGG..',
      '...GGG..',
    ],
    pal: { W: '#fff6c2', Y: '#ffe066', G: '#f0b020' },
  },
  // Ask now: a hand put up
  hand: {
    rows: [
      '.F.F.F..',
      '.F.F.F..',
      '.FFFFF.T',
      '.FFFFFTT',
      '.FFFFFT.',
      '.FFFFF..',
      '..FFFF..',
      '..SSSS..',
    ],
    pal: { F: '#ffcf9e', T: '#f0a878', S: '#5ab0f0' },
  },

  // ---------- the shop's tabs ----------
  places: {
    rows: [
      'LLLLLLLL',
      'LLLLLYYL',
      'LLLWLYYL',
      'LLWWMLLL',
      'LWMMMMLL',
      'WMMMMMMG',
      'GGGGGGGG',
      'gggggggg',
    ],
    pal: { L: '#9ad4ff', Y: '#ffd43b', W: '#ffffff', M: '#8a90b8', G: '#69db7c', g: '#2f9e44' },
  },
  hat: {
    rows: [
      '........',
      '..LAAD..',
      '..LAAD..',
      '..LAAD..',
      '..RRRr..',
      'BLLAAADB',
      '.BBBBBB.',
      '........',
    ],
    pal: { L: '#5e5876', A: '#3e3854', D: '#2c2640', R: '#e8323c', r: '#a8182c', B: '#2c2640' },
  },
  // sunglasses: two teal lenses with a glint each, a bridge, a red frame (it shows on white and on
  // the selected tab alike)
  glasses: {
    rows: [
      '........',
      '........',
      'FFFFFFFF',
      'wLLffwLL',
      'LLD..LLD',
      '.DD...DD',
      '........',
      '........',
    ],
    pal: { F: '#e8402a', f: '#b82c1c', w: '#d4fbff', L: '#2aa8b8', D: '#13707e' },
  },
  bow: {
    rows: [
      '........',
      'LP....PD',
      'LPPKKPPD',
      'PPPKKPPD',
      'PP.KK.DD',
      '..PD.PD.',
      '.PD...PD',
      '........',
    ],
    pal: { L: '#ffb0c8', P: '#ff6b9a', D: '#d6336c', K: '#c2255c' },
  },
  wand: {
    rows: [
      '...y...y',
      '..yyy.W.',
      '...y.Wg.',
      '....gk..',
      '...gk...',
      '..gk...y',
      '.gk.....',
      'gk......',
    ],
    pal: { y: ['#ffd43b', BARE], W: '#ffffff', g: '#6a6480', k: '#2c2640' },
  },
  ball: {
    rows: [
      '..HHWW..',
      '.HWDDWW.',
      'HWDDDDWw',
      'DWWDDWWD',
      'DDWWWWDD',
      'DWWWWWwD',
      '.wWDDws.',
      '..sDDs..',
    ],
    pal: { H: '#ffffff', W: '#efebe2', w: '#c8c9de', s: '#9a9cc0', D: '#2c2a3e' },
  },
  house: {
    rows: [
      '...LR...',
      '..LRRr..',
      '.LRRRRr.',
      'LRRRRRRr',
      '.WWWWWw.',
      '.WbWDDw.',
      '.WWWDDw.',
      '.WWWDDw.',
    ],
    pal: { L: '#ff8a7a', R: '#f05a4a', r: '#c0362e', W: '#fff0d0', w: '#e8d0a0', D: '#8e5232', b: '#74c0fc' },
  },
  sprout: {
    rows: [
      '........',
      '.LL..LG.',
      'LLGg.GGg',
      '.GGgGGg.',
      '...gG...',
      '...gG...',
      '..bbbb..',
      '........',
    ],
    pal: { L: '#a8f0a0', G: '#5ccf6a', g: '#2f9e44', b: '#8e5a32' },
  },
  tree: {
    rows: [
      '...YY...',
      '...GG...',
      '..GLGG..',
      '.GLGrGG.',
      '..GGGg..',
      '.GbGGGg.',
      'GGGGrGgg',
      '...TT...',
    ],
    pal: { Y: '#ffd43b', G: '#40c057', L: '#8ce99a', g: '#2b8a3e', r: '#ff6b6b', b: '#4dabf7', T: '#8e5232' },
  },
  suitcase: {
    rows: [
      '..hhhh..',
      '..h__h..',
      'LBBBBBBD',
      'LBsBBsBD',
      'LBsBBsBD',
      'LBsBBsBD',
      'BBsBBsDD',
      '........',
    ],
    pal: { B: '#d08440', L: '#eca866', D: '#a05a2a', s: '#7a4422', h: '#6a4430' },
  },
  // ---------- small ones, for the small plain-text lines (a 13.6 pixel font) ----------
  'coin-s': {
    rows: [
      '.WWWW.',
      'WwYYYG',
      'WYGwYd',
      'WYGwYd',
      'YYYYGd',
      '.Gddd.',
    ],
    pal: GOLD,
  },
  'gem-s': {
    rows: [
      '.WLAB.',
      'LWLABC',
      'ABABCD',
      '.ALCD.',
      '..AD..',
    ],
    pal: { W: '#ffffff', L: '#c8f0ff', A: '#8fd4ff', B: '#4aa8f0', C: '#2a78d6', D: '#1c56b0' },
  },
  'star-s': {
    rows: [
      '..WY..',
      'WWWYYG',
      '.WYYG.',
      '.YGGG.',
      'YG..GD',
    ],
    pal: GOLD,
  },
  'shield-s': {
    rows: [
      'LLLLLL',
      'LWAABD',
      'LAAABD',
      '.AABD.',
      '..LD..',
    ],
    pal: { L: '#d4d8e6', D: '#8a90ac', W: '#8ac4ff', A: '#4a90e2', B: '#2a62b0' },
  },
  'snowflake-s': {
    full: true,
    rows: [
      'b..b..b',
      '.b.b.b.',
      '..bwb..',
      'bbwWwbb',
      '..bwb..',
      '.b.b.b.',
      'b..b..b',
    ],
    pal: { b: ['#3a8ee6', BARE], w: ['#9ad8ff', BARE], W: ['#ffffff', BARE] },
  },
  'piano-s': {
    rows: [
      'rRRRRd',
      'WkWWkW',
      'WkWWkW',
      'WgWWgW',
      'wwwwww',
    ],
    pal: { r: '#b0604e', R: '#7e3e34', d: '#5a2a24', W: '#ffffff', w: '#d8dcec', g: '#b4b8cc', k: '#2a2438' },
  },
  'tree-s': {
    rows: [
      '..YY..',
      '..GG..',
      '.GLGG.',
      '.GGrg.',
      'GbGGgg',
      '..TT..',
    ],
    pal: { Y: '#ffd43b', G: '#40c057', L: '#8ce99a', g: '#2b8a3e', r: '#ff6b6b', b: '#4dabf7', T: '#8e5232' },
  },
  // the village plants line in Status: growing, grown and thirsty
  oak: {
    rows: [
      '..LGGG..',
      '.LGGGGg.',
      'LGGLGGGg',
      'GGGGGGgg',
      '.gGGGgg.',
      '...TT...',
      '...TT...',
      '..TTTt..',
    ],
    pal: { L: '#a8f0a0', G: '#5ccf6a', g: '#2f9e44', T: '#9a5a36', t: '#6e3c2a' },
  },
  // a wilted flower: a bent stem, its head hanging, one petal falling (dull rose and olive)
  wilt: {
    rows: [
      '..gGg...',
      '.g...g..',
      '.g...PP.',
      '.g..PPPp',
      'lg...pp.',
      '.ll.....',
      '.g....q.',
      '.g......',
    ],
    pal: { g: '#6b7a2a', G: '#8f9c44', l: '#8a9a3c', P: '#b8606e', p: '#8a3e50', q: '#c07080' },
  },
  // the smallest, for the Shop button's corner on a phone (that badge is 18 px inside)
  'lock-b': {
    rows: [
      '.sss.',
      's___S',
      'WWWWd',
      'WYkGd',
      'YGGGd',
    ],
    pal: { ...GOLD, s: '#c8cee4', S: '#8a90ac', k: '#6a3c0c' },
  },
  // ---------- tag size: the little tags on the shop's cards (6 x 6 or smaller, shown at 2) ----------
  // the house's spots (furniture.js HOME_SPOTS)
  'bed-t': {
    rows: [
      'B.....',
      'Bww...',
      'BRRRRr',
      'BRRrrr',
      'bbbbbb',
      'b....b',
    ],
    pal: { B: '#b0703e', b: '#7a4a2a', w: '#ffffff', R: '#5aa0f0', r: '#3a70c8' },
  },
  'plate-t': {
    rows: [
      'f.....',
      'f..ww.',
      'f.wggw',
      'f.wggw',
      'f..ww.',
      'f.....',
    ],
    pal: { f: '#a8aec8', w: '#ffffff', g: '#d6e4f6' },
  },
  'couch-t': {
    rows: [
      '.BBBB.',
      'aBBBBa',
      'acccca',
      'bbbbbb',
      'l....l',
    ],
    pal: { B: '#2a9a9a', c: '#8ae4da', a: '#4ab8b0', b: '#1f7a7a', l: '#6a3a2a' },
  },
  'armchair-t': {
    rows: [
      '.BBB.',
      '.BBB.',
      'aBBBa',
      'accca',
      'aaaaa',
      'a...a',
    ],
    pal: { B: '#f0803c', c: '#ffc070', a: '#c05a28' },
  },
  'palm-t': {
    rows: [
      'gGG.Gg',
      'G.GGG.',
      '..T..G',
      '..T...',
      '.ppp..',
      '.ppp..',
    ],
    pal: { G: '#3aa848', g: '#8ce06a', T: '#a0683a', p: '#d0703a' },
  },
  'lamp-t': {
    rows: [
      '.WYY.',
      'WYYYG',
      'YYYGG',
      '..s..',
      '..s..',
      '.sss.',
    ],
    pal: { W: '#fff6c2', Y: '#ffd84a', G: '#e0a020', s: '#8a90ac' },
  },
  'yarn-t': {
    rows: [
      '.PPPP.',
      'PPpPPP',
      'PpPPpP',
      'PPPpPP',
      'PpPPPp',
      '.PPPpp',
    ],
    pal: { P: '#f06a9a', p: '#b02a62' },
  },
  'frame-t': {
    rows: [
      'FFFFFF',
      'FbbbYF',
      'FbbbbF',
      'FgGbbF',
      'FGGGgF',
      'FFFFFF',
    ],
    pal: { F: '#e0a030', b: '#8ac8ff', Y: '#ffe066', G: '#4a9a3a', g: '#8ce06a' },
  },
  // a pair of notes drawn plainly in one dark purple, with no edge, so the stems stay apart on a tag
  'notes-t': {
    full: true,
    rows: [
      '..PPPPP',
      '..P...P',
      '..P...P',
      '..P...P',
      'PPP.PPP',
      'PP..PP.',
    ],
    pal: { P: ['#5b2fb0', BARE] },
  },
  'fish-t': {
    rows: [
      '.LBB.T',
      'LkBBTT',
      'BwBDTT',
      '.BDD.T',
    ],
    pal: { L: '#9ad4ff', B: '#4a9ae8', D: '#2a6ac0', w: '#e0f4ff', T: '#3a80d0', k: '#1a2a4a' },
  },
  'camera-t': {
    rows: [
      '.hh...',
      'WAAAAB',
      'AkkkAB',
      'AkgkAB',
      'AkkkAB',
      'AAAABB',
    ],
    pal: { h: '#3a3e52', W: '#9aa0b8', A: '#646a82', B: '#454a60', k: '#232536', g: '#4a8ae0' },
  },
  // the garden's spots (gardenrules.js GARDEN_SPOTS)
  'fence-t': {
    rows: [
      'P...P.',
      'Pp..Pp',
      'PprrPp',
      'Pp..Pp',
      'PprrPp',
      'Pp..Pp',
    ],
    pal: { P: '#d8984e', p: '#9a6030', r: '#b87a40' },
  },
  'rock-t': {
    rows: [
      '..WS..',
      '.WSSS.',
      'WSSSSs',
      'SSSSss',
      '.ssss.',
    ],
    pal: { W: '#d8dce8', S: '#a8aec4', s: '#7a8098' },
  },
  'bird-t': {
    rows: [
      '.BB...',
      'oBkB..',
      '.BBBBT',
      '.wBBTT',
      '..l...',
    ],
    pal: { B: '#4a9ae8', T: '#2a6ac0', w: '#d4ecff', k: '#1a2a4a', o: '#ffb030', l: '#e08a20' },
  },
  'bee-t': {
    rows: [
      '.ww.ww',
      '.wwwww',
      'kYkYkY',
      'kYkYkY',
      '.YkYk.',
    ],
    pal: { w: '#e4f4ff', Y: '#ffd23a', k: '#2c2a3e' },
  },
  'chair-t': {
    rows: [
      'B.....',
      'B.....',
      'B.....',
      'BSSSS.',
      'B...B.',
      'B...B.',
    ],
    pal: { B: '#a86a3a', S: '#d8984e' },
  },
  'can-t': {
    rows: [
      '.hh..r',
      'h..h.s',
      'GGGGs.',
      'GGGs..',
      'GGGg..',
      'gggg..',
    ],
    pal: { h: '#2a7a9a', G: '#4ab0e0', g: '#2a80b8', s: '#4ab0e0', r: '#8ad4f4' },
  },
  // the seeds (gardenrules.js SEEDS)
  'sunflower-t': {
    rows: [
      '.YYY.',
      'YbbbY',
      'YbbbY',
      '.YYY.',
      '..G..',
      '.LG..',
    ],
    pal: { Y: '#ffd23a', b: '#8a5228', G: '#3aa848', L: '#8ce06a' },
  },
  'tulip-t': {
    rows: [
      'R.R.R',
      'RRRRr',
      '.RRr.',
      '..G..',
      '.LG..',
      '..G..',
    ],
    pal: { R: '#f0483c', r: '#b82c3c', G: '#3aa848', L: '#8ce06a' },
  },
  'daisy-t': {
    rows: [
      '.W.W.',
      'WWyWW',
      '.W.W.',
      '..G..',
      '.LG..',
      '..G..',
    ],
    pal: { W: '#ffffff', y: '#ffc828', G: '#3aa848', L: '#8ce06a' },
  },
  'lavender-t': {
    rows: [
      '..P..',
      '.PPp.',
      '..Pp.',
      '.PP..',
      '..G..',
      '.LG..',
    ],
    pal: { P: '#a87ae8', p: '#7048b8', G: '#3aa848', L: '#8ce06a' },
  },
  'rose-t': {
    rows: [
      '.RRR.',
      'RrRRR',
      'RRrRr',
      '.Rrr.',
      '..G..',
      '.LG..',
    ],
    pal: { R: '#e8304a', r: '#a01a34', G: '#3aa848', L: '#8ce06a' },
  },
  'poppy-t': {
    rows: [
      '.OOO.',
      'OOkOO',
      '.OOo.',
      '..G..',
      '.LG..',
      '..G..',
    ],
    pal: { O: '#ff6a2c', o: '#c84020', k: '#2c2a3e', G: '#3aa848', L: '#8ce06a' },
  },
  'hibiscus-t': {
    rows: [
      'P.P.y',
      'PPPy.',
      '.PPp.',
      '..G..',
      '.LG..',
      '..G..',
    ],
    pal: { P: '#ff5a9a', p: '#c02a6a', y: '#ffd23a', G: '#3aa848', L: '#8ce06a' },
  },
  'bluebell-t': {
    rows: [
      '.GGG..',
      'G...G.',
      'G..BBB',
      'G..BbB',
      'G..B.B',
      'G.....',
    ],
    pal: { B: '#6a8af0', b: '#3a5ac8', G: '#3aa848' },
  },
  'pansy-t': {
    rows: [
      '.P.P.',
      'PPwPP',
      '.PPP.',
      '..G..',
      '.LG..',
      '..G..',
    ],
    pal: { P: '#ff9ac8', w: '#ffe066', G: '#3aa848', L: '#8ce06a' },
  },
  'lily-t': {
    rows: [
      'W.W.W',
      'WWpWW',
      '.WWW.',
      '..G..',
      '.LG..',
      '..G..',
    ],
    pal: { W: '#ffffff', p: '#ff9ac8', G: '#3aa848', L: '#8ce06a' },
  },
  'carrot-t': {
    rows: [
      '....GG',
      '...GG.',
      '..OO..',
      '.OOo..',
      '.Oo...',
      'O.....',
    ],
    pal: { O: '#ff8a1c', o: '#c85a10', G: '#3aa848' },
  },
  'tomato-t': {
    rows: [
      '.GgG.',
      'RRGRR',
      'RwRRR',
      'RRRRr',
      '.Rrr.',
    ],
    pal: { R: '#f0402c', r: '#b02420', w: '#ffb0a0', G: '#3aa848', g: '#8ce06a' },
  },
  'pumpkin-t': {
    rows: [
      '...g..',
      '.OOgO.',
      'OoOOoO',
      'OoOOoO',
      '.OoOo.',
    ],
    pal: { O: '#ff8a1c', o: '#c85a10', g: '#4a8a3a' },
  },
  'apple-t': {
    rows: [
      '..sL.',
      '.RsR.',
      'RwRRR',
      'RRRRr',
      '.Rrr.',
    ],
    pal: { R: '#e8304a', r: '#a01a34', w: '#ffb0b8', s: '#7a4a2a', L: '#3aa848' },
  },
  'cherry-t': {
    rows: [
      '...GL',
      '..G.G',
      '.G..G',
      'RR.RR',
      'Rr.Rr',
    ],
    pal: { R: '#e8304a', r: '#a01a34', G: '#3aa848', L: '#8ce06a' },
  },
  'orange-t': {
    rows: [
      '..gL.',
      '.OOO.',
      'OwOOO',
      'OOOOo',
      '.Ooo.',
    ],
    pal: { O: '#ff9a1c', o: '#c86a10', w: '#ffd8a0', g: '#4a8a3a', L: '#3aa848' },
  },
  // the cards' own tags and price plates
  'star-t': {
    rows: [
      '..W..',
      '..Y..',
      'WWYYG',
      '.YYG.',
      '.Y.G.',
    ],
    pal: { W: '#fff6c2', Y: '#ffd23a', G: '#e0a020' },
  },
  'suitcase-t': {
    rows: [
      '..hh..',
      'BBBBBB',
      'BsBBsB',
      'BsBBsB',
      'bbbbbb',
    ],
    pal: { h: '#5a3a2a', B: '#d0904e', b: '#9a6030', s: '#7a4a2a' },
  },
  'coin-t': {
    rows: [
      '.WWWY.',
      'WwYYYG',
      'WYGwYd',
      'WYGwYd',
      'YYYYGd',
      '.Gddd.',
    ],
    pal: GOLD,
  },
  'gem-t': {
    rows: [
      '.LWLA.',
      'LWLAAB',
      'ABAABC',
      '.ALBC.',
      '..AC..',
    ],
    pal: { W: '#ffffff', L: '#c8f0ff', A: '#8fd4ff', B: '#4aa8f0', C: '#2a78d6' },
  },
  // ---------- the shop's Moves list headings (items.js SPORTS, and no gear at all) ----------
  // a star jump: arms up, legs apart (no gear needed)
  tumble: {
    rows: [
      'a..HH..a',
      '.a.HH.a.',
      '..aBBa..',
      '...BB...',
      '...bb...',
      '..l..l..',
      '.l....l.',
      'k......k',
    ],
    pal: { ...SKIN, a: '#f0a878', B: '#4a9ae8', b: '#2a6ac0', l: '#f0a878', k: '#3a3450' },
  },
  // a fishing rod bent by a little fish on its line
  rod: {
    rows: [
      '.....RR.',
      '....R..l',
      '...R...l',
      '..R....l',
      '.R.....l',
      'hR....FF',
      'h....FFF',
      '.......F',
    ],
    pal: { R: '#d0703a', h: '#5a3a2a', l: '#c8cee4', F: '#4a9ae8' },
  },
  // a running shoe: laces, a white sole
  shoe: {
    rows: [
      '........',
      '........',
      'RRR.....',
      'RwRR....',
      'RRwRRR..',
      'RRRRRRRr',
      'wwwwwwww',
      '........',
    ],
    pal: { R: '#f0483c', r: '#b82c3c', w: '#ffffff' },
  },
  // a football: brown, pointed at both ends, white laces on top
  football: {
    rows: [
      '........',
      '..bBBb..',
      '.BBwBBB.',
      'BBwwwwBB',
      '.BBwBBB.',
      '..bBBb..',
      '........',
      '........',
    ],
    pal: { B: '#b8683a', b: '#8a4a2a', w: '#ffffff' },
  },
  // a hockey stick with its puck
  hockey: {
    rows: [
      '......h.',
      '.....h..',
      '....h...',
      '...h....',
      '..h.....',
      'bbh.....',
      '........',
      '.....pp.',
    ],
    pal: { h: '#d8984e', b: '#2c2a3e', p: '#2c2a3e' },
  },
  // a sled: red slats on runners that curl up at the front
  sled: {
    rows: [
      '........',
      '........',
      '........',
      'RRRRRR..',
      'rRRRRRr.',
      '.l...l.k',
      'kkkkkkkk',
      '........',
    ],
    pal: { R: '#f0483c', r: '#b82c3c', l: '#8a90ac', k: '#5a5f78' },
  },
  // a shovel: a grey blade, a wooden handle and its grip
  shovel: {
    rows: [
      '.....hhh',
      '......h.',
      '.....h..',
      '....h...',
      '.SSh....',
      'SSSS....',
      'SSs.....',
      '.s......',
    ],
    pal: { h: '#c8884a', S: '#b8bed6', s: '#7a8098' },
  },
  // ---------- the shop's garden headings ----------
  // a leafy plant in a pot (garden things; the seed packets have the sprout)
  potplant: {
    rows: [
      '..G..g..',
      '.GGg.gg.',
      'g.GGgG.g',
      '..GGG...',
      '.PPPPPP.',
      '..pppp..',
      '..pppp..',
      '...pp...',
    ],
    pal: { G: '#3aa848', g: '#8ce06a', P: '#e07a3a', p: '#b0582a' },
  },
  // ---------- the village (js/village.js): drawn one village pixel per art pixel ----------
  // the house's door (shown when the house is pointed at): a plank door with a round top, a
  // window and a brass knob
  door: {
    rows: [
      '..LWWw..',
      '.LWWWWw.',
      '.WBgBWD.',
      '.WgggWD.',
      '.WWWWWD.',
      '.WWWWyD.',
      '.WWWWWD.',
      '.WWWWWD.',
    ],
    pal: { L: '#d9945a', W: '#b8703c', w: '#9a5a2e', D: '#8a4e26', B: '#5a9ad0', g: '#9ad0f4', y: '#ffd43b' },
  },
  // a villager waiting for a parent: an hourglass the size of the little badge it sits in
  'hourglass-t': {
    full: true,
    rows: [
      'BBBBB',
      '.SSS.',
      '..s..',
      '.sSs.',
      'BBBBB',
    ],
    pal: { B: ['#8a5228', BARE], S: ['#f0a81c', BARE], s: ['#ffd86a', BARE] },
  },
  // a visitor's Cheer button: a party popper going off, its cone drawn round (the button is gold)
  'party-t': {
    full: true,
    rows: [
      '...p.y',
      '..kkb.',
      '.kGRk.',
      'kRGk.v',
      'kGk...',
      'kk..g.',
    ],
    pal: { G: ['#ffc83a', BARE], R: ['#ec3c48', BARE], k: ['#5a1c24', BARE], p: ['#ff4f9e', BARE], y: ['#3aa8ff', BARE], b: ['#4ccf62', BARE], v: ['#b066ff', BARE], g: ['#ec3c48', BARE] },
  },
  // the garden's sign: a seedling, and a drop for the plants waiting for water
  'sprout-t': {
    rows: [
      'LL.LG',
      'LGgGg',
      '.gGg.',
      '..G..',
      '.bbb.',
    ],
    pal: { L: '#a8f0a0', G: '#5ccf6a', g: '#2f9e44', b: '#8e5a32' },
  },
  'drop-t': {
    rows: [
      '..L..',
      '..A..',
      '.LAA.',
      'LWAAB',
      'AAAAB',
      '.ABB.',
    ],
    pal: { W: '#e7f5ff', L: '#a5d8ff', A: '#4dabf7', B: '#1c7ed6' },
  },
  // the quest-time signs: the morning's sunrise and the afternoon's sun, and the arrows
  'sunrise-t': {
    rows: [
      'y.yy.y',
      '..OO..',
      '.OWYO.',
      'OYYYYO',
      'BBBBBB',
      '.bbbb.',
    ],
    pal: { y: ['#ff922b', BARE], O: '#ff922b', Y: '#ffd43b', W: '#fff3bf', B: '#4dabf7', b: '#1c7ed6' },
  },
  'sun-t': {
    rows: [
      '.y..y.',
      'y.OO.y',
      '.OWYO.',
      '.OYYO.',
      'y.OO.y',
      '.y..y.',
    ],
    pal: { y: ['#ff922b', BARE], O: '#ff922b', Y: '#ffd43b', W: '#fff3bf' },
  },
  // the arrows on those signs, as pale as the signs' letters
  'up-t': {
    rows: [
      '..WW..',
      '.WWWW.',
      'WWWWWW',
      '..WW..',
      '..WW..',
      '..WW..',
    ],
    pal: { W: '#fff8e7' },
  },
  'down-t': {
    rows: [
      '..WW..',
      '..WW..',
      '..WW..',
      'WWWWWW',
      '.WWWW.',
      '..WW..',
    ],
    pal: { W: '#fff8e7' },
  },
  'left-t': {
    rows: [
      '..W...',
      '.WW...',
      'WWWWWW',
      'WWWWWW',
      '.WW...',
      '..W...',
    ],
    pal: { W: '#fff8e7' },
  },
  'right-t': {
    rows: [
      '...W..',
      '...WW.',
      'WWWWWW',
      'WWWWWW',
      '...WW.',
      '...W..',
    ],
    pal: { W: '#fff8e7' },
  },
  // ---------- the house's little signs (js/house.js), one room pixel per art pixel ----------
  // the fish book: an open book, its two pages with lines of words either side of the dark spine,
  // the red cover under them (drawn with its own edge, so the spine shows between the pages)
  'book-t': {
    full: true,
    rows: [
      '.kk..kk.',
      'kWWkkWWk',
      'kiikkiik',
      'kWWkkWWk',
      'kiikkiik',
      'RRRkkRRR',
      '.RRRRRR.',
    ],
    pal: { k: ['#5a4a6a', BARE], W: ['#ffffff', BARE], i: ['#6a9ae0', BARE], R: ['#d83838', BARE] },
  },
  // the dig's skeleton stand: a bone, a knob at each corner
  'bone-t': {
    rows: [
      'W....W',
      'WWWWWW',
      'WWWWWw',
      'w....w',
    ],
    pal: { W: '#f6efdc', w: '#d6c6a0' },
  },
  // the trophy shelf: the trophy (above) made small for the sign, a cup with ears on a stem and a wooden base
  'trophy-t': {
    rows: [
      '.wWYG.',
      'YWYYGd',
      '.YYGd.',
      '..YG..',
      '.PPPp.',
    ],
    pal: { ...GOLD, P: '#9a5a36', p: '#6e3c2a' },
  },
  // the family's game scores: three bars of different heights and colors on a line
  'chart-t': {
    rows: [
      '....Bb',
      '..GgBb',
      'RrGgBb',
      'RrGgBb',
      'aaaaaa',
    ],
    pal: { R: '#ff7070', r: '#d63a3a', G: '#69db7c', g: '#2f9e44', B: '#74c0fc', b: '#2f80d0', a: '#9a9eb8' },
  },
  // a present under the tree: the gift (above) made small, its bow's two loops, the lid and the box
  'gift-t': {
    rows: [
      'YY..YY',
      'LRYYRR',
      'rrYYrr',
      'LRYYRr',
      'rrYyrr',
    ],
    pal: { L: '#ff8a8a', R: '#f0505a', r: '#c02a3a', Y: '#ffd84a', y: '#e0a020' },
  },
  // the little games' puzzle box: two pieces joined, the green one's knob in the yellow one
  'puzzle-t': {
    rows: [
      'GGGYYY',
      'LGGYWY',
      'GGGGYY',
      'GGGYYY',
      'GggYyy',
    ],
    pal: { L: '#8ce99a', G: '#40c057', g: '#2b8a3e', Y: '#ffd43b', W: '#fff3bf', y: '#f08c00' },
  },
  // ---------- the garden's talk box (js/garden.js), beside the coin and the shovel ----------
  // keep a flower: a clay jar with two handles
  jar: {
    rows: [
      '..wPPp..',
      '.p.Pp.p.',
      '.pPPPpp.',
      '.PWPPPp.',
      'PWPPPPpp',
      'PWPPPPpp',
      '.PPPPpp.',
      '..pppp..',
    ],
    pal: { w: '#f8b880', W: '#f4a868', P: '#d9783a', p: '#a8522a' },
  },
  // keep a vegetable: a woven basket with its handle
  basket: {
    rows: [
      '..hhhh..',
      '.h....h.',
      '.h....h.',
      'WWWWWWWW',
      'BbBbBbBb',
      'bBbBbBbB',
      '.BbBbBb.',
      '..bbbb..',
    ],
    pal: { h: '#a8703a', W: '#f0c080', B: '#d8a060', b: '#a8703a' },
  },
  // pick another chore for a plant: two chain links hooked together
  link: {
    rows: [
      '....SSS.',
      '...S___s',
      '...S___s',
      '.LLSs_s.',
      'L___sss.',
      'L___l...',
      'L___l...',
      '.lll....',
    ],
    pal: { S: '#c4cade', s: '#8a90ac', L: '#9aa2bc', l: '#626a88' },
  },
  // open the shop: a shopping cart, its red grip and handle, a basket of wires and two wheels
  cart: {
    rows: [
      'rh......',
      '.hSSSSSS',
      '.hS_S_Ss',
      '..SSSSSs',
      '..S_S_s.',
      '..Sssss.',
      '..h...h.',
      '..k...k.',
    ],
    pal: { r: '#f0483c', h: '#8a90ac', S: '#d4d8e8', s: '#9aa0b8', k: '#3a3450' },
  },
  // ---------- the workshop's materials (js/craftmats.js), one for each jar ----------
  // Wood: a stack of planks tied with a strap, their ends showing
  'mat-wood': {
    rows: [
      'WWWWbWWe',
      'wwkwbwwE',
      '....b...',
      'WWWWbWWe',
      'wwwwbkwE',
      '....b...',
      'WWWWbWWe',
      'wkwwbwwE',
    ],
    pal: { W: '#e8b070', w: '#b87a40', k: '#8a5426', e: '#f6d8a8', E: '#d0a060', b: '#7a5232' },
  },
  // Stone: a cut grey block, its top lit
  'mat-stone': {
    rows: [
      '.LLLLLL.',
      'LWLLLLLs',
      'MMMMMMMD',
      'MMMMNMMD',
      'MNMMMMMD',
      'MMMMMMND',
      'MMMNMMMD',
      '.MMMMMD.',
    ],
    pal: { W: '#f6f6f2', L: '#d6d6d2', s: '#b0b0ae', M: '#a8a8a6', N: '#8a8a88', D: '#767678' },
  },
  // Clay: a soft orange lump
  'mat-clay': {
    rows: [
      '........',
      '...OOO..',
      '..OYYOO.',
      '.OYYOOOo',
      'OOYOOOOo',
      'OOOOOOoo',
      'OOOOOooo',
      '.ooooooo',
    ],
    pal: { Y: '#ffb880', O: '#f07a3a', o: '#c45a28' },
  },
  // Iron: a dark bar with rivets
  'mat-iron': {
    rows: [
      '........',
      '.HHHHHH.',
      'HhrhrhrG',
      'GGGGGGGg',
      'GGGGGGGg',
      'GGGGGGgg',
      '.gggggg.',
      '........',
    ],
    pal: { H: '#a4aab4', h: '#7c828e', r: '#d4d8e0', G: '#5c616c', g: '#40444e' },
  },
  // Ember: a black rock with one glowing crack (one gentle line: never a zigzag)
  'mat-ember': {
    rows: [
      '..GGKK..',
      '.GKKKKK.',
      'GKKKKoKK',
      'KKKKoKKk',
      'KKKyKKKk',
      'KKoKKKkk',
      '.KoKKkk.',
      '..kkkk..',
    ],
    pal: { G: '#5e5458', K: '#3a3236', k: '#262024', o: '#ff8a24', y: '#ffd24a' },
  },
  // Sea Glass: a smooth blue-green shard
  'mat-seaglass': {
    rows: [
      '...aA...',
      '..aAAb..',
      '.aWAAbb.',
      'aWAAAbbc',
      'aAAAbbbc',
      '.AAbbbc.',
      '..bbcc..',
      '...cc...',
    ],
    pal: { W: '#eafff8', a: '#b8f0e0', A: '#7ad8c2', b: '#4ab2a2', c: '#30908a' },
  },
  // Star Metal: a thick silver hexagon (a light streak, never a cross)
  'mat-starmetal': {
    rows: [
      '........',
      '..MMMM..',
      '.MWWLLm.',
      'MWLLLLLm',
      'MLLLLLmm',
      '.mLLLmm.',
      '..mmmm..',
      '........',
    ],
    pal: { W: '#ffffff', L: '#dfe6f4', M: '#b4bccf', m: '#848ca6' },
  },
  // Vine: a big leaf off the vine
  'mat-vine': {
    rows: [
      '......Ll',
      '....LLLl',
      '..LLLLvl',
      '.LLLLvll',
      '.LLLvlll',
      'LLLvllg.',
      'Lvvllg..',
      'v.gg....',
    ],
    pal: { L: '#8ad866', l: '#4fa83e', g: '#2e7a2e', v: '#d0f4a8' },
  },
  // Prism: a small rainbow crystal
  'mat-prism': {
    rows: [
      '...WR...',
      '..WRRO..',
      '.WRROOY.',
      '.RROOYY.',
      '.ROOYYG.',
      '.OOYYGG.',
      '.OYYGGB.',
      '.YYGGBB.',
    ],
    pal: { W: '#ffffff', R: '#ff6060', O: '#ffa444', Y: '#ffe266', G: '#66d488', B: '#5ea4ff' },
  },
  // ---------- the village's talk box (js/village.js) ----------
  // the kid's own plan on a quest card: a sheet with a pencil (the plan above, made small)
  'note-t': {
    rows: [
      'WPPp.e',
      'PiiYy.',
      'PPYy..',
      'PiTp..',
      'PPPp..',
      'PPPp..',
    ],
    pal: { W: '#ffffff', P: '#f4f4fa', p: '#d4d6e8', i: '#8ab4f0', e: '#ff8aa8', Y: '#ffd43b', y: '#f0a020', T: '#d8a070' },
  },
};

// ---------- building ----------

/** An icon's pixels: { w, h, px: rows of colors (null = see-through) }, its edge worked out. */
function build(def) {
  const fw = Math.max(...def.rows.map((r) => r.length));
  const fh = def.rows.length;
  const look = (x, y) => {
    const ch = def.rows[y]?.[x];
    if (!ch || ch === '.' || ch === '_') return null;
    const p = def.pal[ch];
    if (!p) throw new Error(`iconart: no color for '${ch}'`);
    return Array.isArray(p) ? { c: p[0], bare: p[1] === BARE } : { c: p, bare: false };
  };
  const hole = (x, y) => def.rows[y]?.[x] === '_';
  const pad = def.full ? 0 : 1; // a full grid is the whole picture; otherwise the edge goes round it
  const w = fw + pad * 2; const h = fh + pad * 2;
  const px = [];
  for (let y = 0; y < h; y += 1) {
    const row = [];
    for (let x = 0; x < w; x += 1) {
      const fx = x - pad; const fy = y - pad;
      const me = look(fx, fy);
      if (me) { row.push(me.c); continue; }
      if (hole(fx, fy)) { row.push(null); continue; }
      // an edge pixel: a deep shade of the part it sits against, lighter on the lit top and left
      const solid = (q) => (q && !q.bare ? q : null);
      const below = solid(look(fx, fy + 1)); const right = solid(look(fx + 1, fy));
      const n = below || right || solid(look(fx, fy - 1)) || solid(look(fx - 1, fy));
      row.push(n ? deepOf(n.c, below || right ? 0.17 : 0.12) : null);
    }
    px.push(row);
  }
  return { w, h, px };
}

/** Runs of one color along each row, as SVG rects. */
function rectsOf({ w, h, px }) {
  let out = '';
  for (let y = 0; y < h; y += 1) {
    let x = 0;
    while (x < w) {
      const c = px[y][x];
      if (!c) { x += 1; continue; }
      let n = 1;
      while (x + n < w && px[y][x + n] === c) n += 1;
      out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${c}"/>`;
      x += n;
    }
  }
  return out;
}

const built = new Map();
function drawn(name) {
  if (!built.has(name)) {
    const def = ICONS[name];
    if (!def) throw new Error(`iconart: no icon '${name}'`);
    const b = build(def);
    built.set(name, { ...b, rects: rectsOf(b) });
  }
  return built.get(name);
}

export const ICON_NAMES = Object.keys(ICONS);

/** An icon's pixels (for the icon sheet and the tests): { w, h, px: rows of colors or null }. */
export function iconPixels(name) {
  const { w, h, px } = drawn(name);
  return { w, h, px };
}

/** An icon's letter grid as written (for the tests): { rows, pal, full }, copies. */
export function iconDef(name) {
  const def = ICONS[name];
  if (!def) throw new Error(`iconart: no icon '${name}'`);
  return { rows: [...def.rows], pal: { ...def.pal }, full: Boolean(def.full) };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * An icon's markup. It is hidden from screen readers unless it is the only name of something:
 * then pass label (it becomes role="img" with that name). cls adds classes (a size, say).
 */
export function icon(name, { label = '', cls = '' } = {}) {
  const d = drawn(name);
  const who = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
  return `<span class="ic${cls ? ` ${cls}` : ''}" data-icon="${name}" style="--iw:${d.w};--ih:${d.h}" ${who}><svg viewBox="0 0 ${d.w} ${d.h}" shape-rendering="crispEdges" focusable="false" xmlns="http://www.w3.org/2000/svg">${d.rects}</svg></span>`;
}

// The game's things named in a sentence (a price, a gem, a strong week's star) are drawn as icons
// too, so a line does not mix the device's emoji with the pixel icons beside it. Each keeps a name
// for screen readers, which read the emoji's name before.
const IN_WORDS = {
  '🪙': ['coin', 'coin'], '💎': ['gem', 'gem'], '⭐': ['star', 'star'], '🌟': ['star', 'star'],
  '🛡': ['shield', 'shield'], '❄': ['snowflake', 'snowflake'], '💪': ['dumbbell', 'muscle'],
  '🎹': ['piano', 'piano'], '🎄': ['tree', 'Christmas tree'],
};
const IN_WORDS_RE = new RegExp(`(${Object.keys(IN_WORDS).join('|')})\\uFE0F?`, 'gu');

/**
 * Markup (already escaped) with each of those emoji in it drawn as its icon. small: the small
 * drawings (name-s), for the small plain-text lines, where the big ones would crowd the words.
 */
export function iconize(html, { small = false } = {}) {
  return String(html).replace(IN_WORDS_RE, (_, e) => {
    const [name, label] = IN_WORDS[e];
    return icon(small && ICONS[`${name}-s`] ? `${name}-s` : name, { label });
  });
}
