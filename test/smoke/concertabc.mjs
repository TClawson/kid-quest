// Browser check for the concert pieces' newer notation (js/concert.js longAbc, js/arrange.js
// readAbcBar): a small made-up piece with triplets ('(3'), grace notes ('{Aadc}'), a joined
// section (the part before it going on in a new key and speed) and the left hand's clef
// changing inside a section (lhClef) is engraved by the app's own abcjs with no warnings, with
// the note names under it, as the songbook and the printed sheets draw it. abcjs starts every
// line of a voice in the clef the voice was given (bass), so the treble clef is written again
// at the start of each line it lasts into; this checks each line's clef as abcjs reads it.
// Run: node test/smoke/concertabc.mjs
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import path from 'node:path';
import assert from 'node:assert/strict';
import { longAbc } from '../../js/concert.js';
import { lineRanges } from '../../js/sheetmusic.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

const sections = [
  {
    name: 'The storm', meter: '6/8', key: 'Dm', bpm: 108, lhClef: { 2: 'treble', 5: 'bass' },
    rh: ['!f! (3d2f2a2', '"_rit."(3[Bg]ed e3', '{Aadc}[Acea]6', 'd6', '!arpeggio!{^c}[^cea]6', 'd6'],
    lh: ['D,6', 'D,6', '[DF]6', '[DA]6', '[EA]6', 'D,6'],
    chords: ['Dm', 'Gm', 'A', 'Dm', 'A', 'Dm'],
  },
  {
    name: 'The storm', joined: true, meter: '6/8', key: 'Em', bpm: 126, lhClef: { 0: 'treble', 1: 'bass' },
    rh: ['!ff! e6', '(3e2g2b2'],
    lh: ['[EG]6', 'E,6'],
    chords: ['Em', 'Em'],
  },
  {
    name: 'The calm', key: 'C', bpm: 80,
    rh: ['!p! {d}c6', '!mp!"_dim. e rit."[Gc]2 (3c\'ba'],
    lh: ['C,6', 'C,6'],
    chords: ['C', 'C'],
  },
];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<div id="music"></div>');
await page.addScriptTag({ path: path.join(root, 'js/vendor/abcjs.js') });

for (const [perLine, names] of [[2, true], [4, false], [3, true]]) {
  const abc = longAbc('x', 'hard', { perLine, names }, sections);
  const got = await page.evaluate((text) => {
    const el = document.getElementById('music');
    el.innerHTML = '';
    const [tune] = ABCJS.renderAbc(el, text, { add_classes: true, oneSvgPerLine: true });
    const lines = tune.lines.filter((l) => l.staff);
    const all = lines.flatMap((l) => l.staff.flatMap((st) => st.voices.flat()));
    return {
      warnings: (tune.warnings || []).map(String),
      // each line's clef for the right and the left hand, where the line starts
      clefs: lines.map((l) => l.staff.map((st) => st.clef?.type)),
      graces: all.filter((e) => e.gracenotes).map((e) => e.gracenotes.length),
      triplets: all.filter((e) => e.startTriplet).length,
      lyrics: el.querySelectorAll('.abcjs-lyric').length,
    };
  }, abc);
  assert.deepEqual(got.warnings, [], `${perLine} a line: no warnings\n${abc}`);
  assert.deepEqual(got.graces, [4, 1, 1], 'every group of grace notes');
  assert.equal(got.triplets, 4, 'every triplet');
  // each line starts in the clef lhClef puts its first bar in: the right hand always in treble
  const want = sections.flatMap((sec) => lineRanges(sec.rh.length, perLine).map(([at]) => {
    let clef = 'bass';
    for (let b = 0; b <= at; b += 1) clef = sec.lhClef?.[b] || clef;
    return ['treble', clef];
  }));
  assert.deepEqual(got.clefs, want, `${perLine} a line: each line's clefs`);
  if (names) {
    const words = abc.split('\n').filter((l) => l.startsWith('w:')).join(' ').split(/[\s|]+/).filter((w) => w && w !== 'w:');
    assert.equal(got.lyrics, words.length, 'a note name for each note: none for the grace notes');
  }
  console.log(`${perLine} a line: engraved with no warnings, left hand ${got.clefs.map((c) => c[1]).join(' ')}`);
}

await browser.close();
console.log('concert notation: ok');
