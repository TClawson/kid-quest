// Pictures of the treasure hill finds (finds.js), in pixels: each shape is an 8x8 mask in three
// tones (a: the find's main color, b: its dark color, c: its light color), and the picture gets
// a 1-pixel edge, so it is 10x10. findCells gives the colors; findPic draws a canvas.
//
// Since the third art review (step 4) the edge is a deep shade of the find's own darkest color
// instead of one ink for all (still firmly dark: a find flies past while sledding), a little
// lighter along the lit top and left, and each find gets one clear light where its lightest tone
// sits nearest the upper left. The pinecone, the geode (and thunderegg) and the sand dollar have
// new masks that look more like what they are: the geode is a rough rind round a pale band and
// one jagged crystal at its heart, its light on the crystal's tip (one dark shape, so it never
// reads as a face).

import { deepOf } from './propart.js';
import { hexRgb, mix } from './pixelkit.js';

// '.' empty, a main, b dark, c light
const SHAPES = {
  cone: ['...bb...', '..cacb..', '.cabcab.', '.bcabcb.', '.cabcab.', '..bcab..', '..cabb..', '...bb...'],
  acorn: ['...b....', '.bbbbbb.', 'bbcbbbbb', '.aaaaaa.', '.acaaaa.', '.aaaaaa.', '..aaaa..', '...aa...'],
  crystal: ['...c....', '..cab...', '..cab...', '.ccaab..', '.caaab..', '.caaab..', '.caaab..', '..bbb...'],
  geode: ['...aaa..', '.aaccaa.', 'aacbccaa', 'acbbbcca', 'accbbbca', 'acccbcca', '.aaccaa.', '..aaaa..'],
  antler: ['a.....a.', 'a..a..a.', 'aa.a.aa.', '.aaaaa..', '...aa...', '...ab...', '...ab...', '...bb...'],
  clover: ['.aa.aa..', 'aaaaaaa.', 'aacacaa.', '.aaaaa..', 'aacacaa.', 'aaaaaaa.', '.aa.aa.b', '......b.'],
  horseshoe: ['..aaaa..', '.acccca.', 'ab....ba', 'aa....aa', 'ab....ba', 'aa....aa', 'ab....ba', 'aa....aa'],
  shard: ['........', '..ca....', '.caaa...', '.caaaab.', 'caaaaab.', '.aaaabb.', '..abb...', '........'],
  flint: ['...aa...', '..acaa..', '.acaaab.', 'acaaaabb', '.aaaab..', '..aabb..', '...b....', '........'],
  key: ['........', '.aa.....', 'acca....', 'a..aaaaa', 'a..abbbb', '.aa..b.b', '.....b.b', '........'],
  coin: ['..bbbb..', '.baccab.', 'bacaaaab', 'bcabbaab', 'bcaabaab', 'baaaaaab', '.baaaab.', '..bbbb..'],
  ring: ['...bc...', '..bccb..', '...bb...', '.aa..aa.', 'a......a', 'a......a', '.a....a.', '..aaaa..'],
  scallop: ['...aa...', '.acaaca.', 'acacacaa', 'acacacaa', 'acacacaa', '.aaaaaa.', '...bb...', '..bbbb..'],
  snail: ['..aaaa..', '.acccaa.', 'acbbbcaa', 'acbaabca', 'acbcbbca', '.acccca.', '..aaaab.', '.....bb.'],
  pebble: ['........', '..aaaa..', '.acaaab.', 'acaaaaab', 'aaaaaabb', '.abbbbb.', '..bbbb..', '........'],
  sanddollar: ['..aaaa..', '.aaacaa.', 'acaabaca', 'aaabbbaa', 'aaabcbaa', 'acaabaca', '.aaacab.', '..abbb..'],
  tooth: ['aaaaaaa.', 'bccccab.', '.bccab..', '.bcaab..', '..cab...', '..cab...', '...b....', '........'],
  conch: ['....c...', '...cac..', '..caaca.', '.caaaaa.', 'caaaaaab', '.cabaab.', '..cbbb..', '...bb...'],
  urchin: ['..aaaa..', '.acacaa.', 'acacacaa', 'aacacaca', 'acacacaa', 'aacacaca', '.aaaaaa.', '..bbbb..'],
  nautilus: ['..aaaa..', '.abbbca.', 'abcaabca', 'abaccbca', 'abacbbca', 'abaaaaca', '.abbbba.', '..aaaa..'],
  pearl: ['........', '........', '..aaaa..', '.accaaa.', '.acaaab.', '.aaaabb.', '..abbb..', '........'],
  rock: ['........', '..aaa...', '.acaaaa.', 'acaabaab', 'aaaaaabb', 'abaaabbb', '.bbbbbb.', '........'],
  hair: ['c...c..c', '.c.cc.c.', '.cccacc.', '..aaaaa.', '.aacaaa.', 'aaaaacaa', '.aaaaaa.', '..bbbb..'],
  spindle: ['b.......', '.ba.....', '.aaaa...', '.aacaab.', '..aacaab', '...aacab', '....bbb.', '.......b'],
  pod: ['...b....', '..aaaa..', '.acaaab.', 'acaaaaab', 'aaabbaab', 'aaabbaab', '.aaaaab.', '..bbbb..'],
  cacaopod: ['..aa....', '.acaa...', '.acaab..', 'acaaab..', 'acaaabb.', '.aaaabb.', '..aabb..', '...bb...'],
  fluff: ['..aaaa..', '.aaaaaa.', 'aaaaaaaa', 'aaaccaaa', 'aabccaaa', 'aaaaaaab', '.abbabb.', '........'],
  nugget: ['........', '..aa.a..', '.acaaaa.', 'acaabaa.', 'aaaaaab.', '.aabbbb.', '..bb....', '........'],
  amber: ['..aaaa..', '.acaaaa.', 'acaaaaaa', 'aaabbaaa', 'aabbbbaa', 'aaabbaab', '.aaaaab.', '..bbbb..'],
  gem: ['..cccc..', '.ccaaab.', 'caaaaabb', 'caaaaaab', '.aaaaab.', '..aaab..', '...ab...', '........'],
  agate: ['..aaaa..', '.acccca.', 'acaaaaca', 'acabbaca', 'acabbaca', 'acaaaaca', '.acccca.', '..aaaa..'],
  molar: ['........', '..aaaa..', '.acacaca', 'acacacaa', 'acacacab', 'acacacab', '.bbbbbb.', '........'],
  meteorite: ['..aaa...', '.acaaaa.', 'acbaabaa', 'aaaaaaab', 'abaaabab', 'aaabaabb', '.abbbbb.', '..bb....'],
  beads: ['..aa....', '.acab...', '.abbaa..', '..acaab.', '.aabbb..', 'acab.aa.', 'abb.acab', '.b..abb.'],
  pallasite: ['..aaaa..', '.acaaba.', 'abccaaca', 'acaabcca', 'aabccaca', 'accaabaa', '.aaacca.', '..aaaa..'],
  cube: ['........', '.ccccca.', 'cccccab.', 'aaaaabb.', 'aaaaabb.', 'aaaaabb.', 'aaaaab..', '........'],
  opal: ['..aaaa..', '.abccaa.', 'abcabcaa', 'acbcaaba', 'aacbcbca', 'abaacbaa', '.abbcaa.', '..aaaa..'],
  sundisc: ['.a.aa.a.', '..aaaa..', 'aaaccaaa', '.acaacab', '.acaaab.', 'aaabbaab', '..abbb..', '.b.bb.b.'],
  palmate: ['a.a.a.a.', 'acaaaaa.', '.aaaaaa.', '..aaaaa.', '...aaa..', '...ab...', '..bab...', '..bb....'],
  bigtooth: ['bbbbbbbb', 'bbbbbbbb', 'aaaaaaaa', 'acaaaaaa', '.acaaaa.', '.aacaaa.', '..aaaa..', '...aa...'],
  ironmet: ['..aaaa..', '.acbaab.', 'aabbacaa', 'acaaabba', 'abbacaaa', 'aaaabbab', '.abaaab.', '..bbbb..'],
  ribbed: ['..abab..', '.babcba.', 'abcaacba', 'bacbbcab', 'abcbacba', 'bacaacab', '.abcbba.', '..baba..'],
  dome: ['........', '...aa...', '..acca..', '.acbbca.', 'acbaabca', 'aaaaaaaa', '.bbbbbb.', '........'],
  potshard: ['a.......', 'aa......', 'aca.....', 'aaaa....', 'cccca...', 'aaaaab..', 'aaaaabb.', 'bbbbbbbb'],
  hexpoint: ['...cc...', '..caab..', '.caaabb.', '.caaabb.', '.caaabb.', '.caaabb.', '.caaabb.', '.cbbbbb.'],
  fist: ['.....aa.', '..cab..a', '.cabcab.', 'cabcabca', 'abcabcab', 'bcabcab.', '.abcab..', '..bab...'],
  nutmeg: ['..aaaa..', '.acbaaa.', 'accabaab', 'abaabbab', 'aabaabab', 'aabaaabb', '.abaabb.', '..bbbb..'],
  dice: ['.ccccc..', 'cbacbab.', 'caaaaab.', 'caabaab.', 'caaaaabc', 'cbacbabb', '.bbbbbba', '....caab'],
  ball: ['..aaaa..', '.accaaa.', 'acccaaab', 'accaaaab', 'aaaaaabb', 'aaaaabbb', '.aabbbb.', '..bbbb..'],
  astrolabe: ['...bb...', '..acca..', '.a.ac.b.', 'a..ac..b', 'cccccccb', 'a..ab..b', '.a.ab.b.', '..abbb..'],
  larimar: ['..caaa..', '.cacaab.', 'caaccaab', 'acaaacab', 'aaccaaab', 'aacaacbb', '.aaacbb.', '..bbbb..'],
  stepcut: ['.cccccc.', 'caaaaaab', 'cacccbab', 'caccabab', 'cacabbab', 'cabbbbab', 'caaaaaab', '.bbbbbb.'],
};

const lum = (hex) => { const [r, g, b] = hexRgb(hex); return 0.299 * r + 0.587 * g + 0.114 * b; };

/** The 10x10 picture of a find (an object from finds.js with shape and colors), as rows of colors or null. */
export function findCells(find) {
  const mask = SHAPES[find?.shape] || SHAPES.pebble;
  const [a, b, c] = find?.colors || ['#adb5bd', '#495057', '#f8f9fa'];
  const tone = { a, b, c };
  const out = Array.from({ length: 10 }, () => Array(10).fill(null));
  mask.forEach((row, y) => [...row].forEach((ch, x) => { if (tone[ch]) out[y + 1][x + 1] = tone[ch]; }));
  // the one clear light: the lightest tone the mask uses, where it sits nearest the upper left
  const used = ['a', 'b', 'c'].filter((k) => mask.some((r) => r.includes(k)));
  const light = used.reduce((m, k) => (lum(tone[k]) > lum(tone[m]) ? k : m), used[0]);
  let at = null;
  mask.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === light && (!at || x + y < at[0] + at[1])) at = [x, y]; }));
  if (at) out[at[1] + 1][at[0] + 1] = mix(tone[light], '#fffbea', 0.6);
  // the edge: every empty pixel next to a filled one, in a deep shade of the find's darkest color
  const dark = [a, b, c].reduce((m, k) => (lum(k) < lum(m) ? k : m));
  const lit = deepOf(dark, 0.17); const shade = deepOf(dark, 0.12);
  const filled = (x, y) => y >= 0 && y < 10 && x >= 0 && x < 10 && Boolean(out[y][x]);
  const ring = [];
  for (let y = 0; y < 10; y += 1) for (let x = 0; x < 10; x += 1) {
    if (out[y][x]) continue;
    if (filled(x, y + 1) || filled(x + 1, y)) ring.push([x, y, lit]);
    else if (filled(x - 1, y) || filled(x, y - 1)) ring.push([x, y, shade]);
  }
  for (const [x, y, col] of ring) out[y][x] = col;
  return out;
}

/** A find's picture as a canvas, z screen pixels per picture pixel (in a browser). */
export function findPic(find, z = 1) {
  const cells = findCells(find);
  const c = document.createElement('canvas');
  c.width = 10 * z; c.height = 10 * z;
  const x = c.getContext('2d');
  cells.forEach((row, j) => row.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i * z, j * z, z, z); } }));
  return c;
}

/** The shapes there are pictures for (for tests). */
export const FIND_SHAPES = Object.keys(SHAPES);
