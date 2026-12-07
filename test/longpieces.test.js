// The songbook's concert pieces (js/concert.js, js/longpieces.js): two voices in a hand,
// every bar of every level written so far whole (in its part's meter) and playable, opened by
// the upright piano, bought like any piece, and played with each part at its own speed (which
// may slide), held bars held, short notes short and rolled chords rolled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeAudio } from './helpers/fake-audio.mjs';
import { readAbcBar, LEVELS } from '../js/arrange.js';
import { signature, SONGBOOK, songbookFor, songBuyCheck, buySong, songsBought, songItemId, SONG_PRICE } from '../js/sheetmusic.js';
import { LONG_PIECES } from '../js/longpieces.js';
import {
  CONCERT, CONCERT_TIER, FERMATA_HOLD, SHORT, ROLL_STEP, DYNAMICS, concertBookFor, isLongPiece, longLevels, longLevel, longSections,
  longBars, longNotes, longTimeline, longAbc, longFacts, longChordLabel, longLeadSheet, cancels, barEighths, beatEighths, barBpm, sectionMeter,
  longParts, GRACE_LEN,
} from '../js/concert.js';
import { shelfSongs } from '../js/studiorules.js';
import { itemById } from '../js/items.js';

// the piano voice plays through the browser's AudioContext: give it one that writes the notes down
const { FakeAudioContext, played, contexts } = fakeAudio();
globalThis.window = { AudioContext: FakeAudioContext };
const { playTimeline, playNotes, barAt } = await import('../js/music.js');

const C = signature('C');
const F = signature('F');
const midis = (r) => r.events.map((e) => e.notes.map((n) => n.midi));
const close = (a, b, what = '') => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is ${b}`);

// ---------- reading two voices ----------

test('two voices in a hand: & starts the next voice from the start of the bar', () => {
  const r = readAbcBar('d4 de & B2 A2 B2', C);
  assert.deepEqual(r.events.map((e) => [e.voice, e.start, e.len]), [[0, 0, 4], [0, 4, 1], [0, 5, 1], [1, 0, 2], [1, 2, 2], [1, 4, 2]]);
  assert.deepEqual(r.lengths, [6, 6]);
  assert.equal(r.length, 6);
  assert.deepEqual(r.errors, []);
  // one voice is as it always was
  const one = readAbcBar('c4 d2', C);
  assert.deepEqual(one.lengths, [6]);
  assert.ok(one.events.every((e) => e.voice === 0 && !e.hidden));
  // a voice too short shows in lengths
  assert.deepEqual(readAbcBar('c6 & C4', C).lengths, [6, 4]);
});

test('x is a rest that isn\'t printed', () => {
  const r = readAbcBar('G,,6 & x2 [D,G,]2 [D,G,]2', C);
  assert.deepEqual(midis(r), [[43], [], [50, 55], [50, 55]]);
  assert.deepEqual(r.events.map((e) => Boolean(e.hidden)), [false, true, false, false]);
  assert.deepEqual(r.lengths, [6, 6]);
  assert.equal(readAbcBar('z6', C).events[0].hidden, undefined, 'z is a rest that is printed');
});

test('accidentals don\'t carry from one voice to the other', () => {
  assert.deepEqual(midis(readAbcBar('^F4 F2 & F6', C)), [[66], [66], [65]]);
  assert.deepEqual(midis(readAbcBar('B6 & =B6', F)), [[70], [71]], 'the key signature still holds in each voice');
});

const piece = (sections) => sections.map((s) => ({ name: 'Part', key: 'C', bpm: 60, ...s }));

test('ties are taken up by the same note where the tied note ends, in either voice and bar', () => {
  const sections = piece([{
    rh: ['c4 c2- & E6', 'c6 & z6', 'G2- z4 & z2 G4'],
    lh: ['C,6', 'C,6', 'C,6'],
    chords: ['C', 'C', 'C'],
  }]);
  const rh = longNotes('x', 'hard', sections).filter((n) => n.hand === 'rh');
  // c2- ties into the next bar's c6; G2- in voice 1 is taken up by voice 2's G4
  assert.deepEqual(rh.map((n) => [n.midi, n.start, n.len]), [[64, 0, 6], [72, 0, 4], [72, 4, 8], [67, 12, 6]]);
  // a tie with nothing to take it up just ends
  const lone = piece([{ rh: ['c6-', 'd6'], lh: ['C,6', 'C,6'], chords: ['C', 'C'] }]);
  assert.deepEqual(longNotes('x', 'hard', lone).filter((n) => n.hand === 'rh').map((n) => [n.midi, n.len]), [[72, 6], [74, 6]]);
});

// ---------- the music written so far ----------

for (const [id, p] of Object.entries(LONG_PIECES)) {
  test(`${p.name}: every bar of every level is whole, reads cleanly and stays on the piano`, () => {
    assert.ok(isLongPiece(id) && id.startsWith('long:'));
    assert.ok(itemById(p.map), `${p.map} is a map`);
    assert.ok(p.name && p.story && !/—/.test(p.story + p.name), 'a name and a story, no long dashes');
    const levels = longLevels(id);
    assert.ok(levels.length >= 1, 'at least one level written');
    assert.deepEqual(levels, LEVELS.filter((l) => p.levels[l]), 'only the levels written');
    const names = longSections(id, levels[0]).map((s) => s.name);
    const joins = longSections(id, levels[0]).map((s) => Boolean(s.joined));
    for (const level of levels) {
      const sections = longSections(id, level);
      assert.deepEqual(sections.map((s) => s.name), names, `${level}: the same parts, in the same order`);
      assert.deepEqual(sections.map((s) => Boolean(s.joined)), joins, `${level}: joined on the same sections`);
      assert.ok(!sections[0].joined, `${level}: the first section is joined to nothing`);
      for (const s of sections) {
        assert.ok(s.joined === undefined || s.joined === true, `${level} ${s.name}: joined is true or left out`);
        for (const [b, clef] of Object.entries(s.lhClef || {})) assert.ok(Number(b) < s.rh.length && ['treble', 'bass'].includes(clef), `${level} ${s.name}: clef ${clef} on bar ${b}`);
        const sig = signature(s.key);
        assert.ok(s.bpm >= 40 && s.bpm <= 200, `${level} ${s.name}: speed ${s.bpm}`);
        assert.equal(s.lh.length, s.rh.length, `${level} ${s.name}: both hands`);
        assert.equal(s.chords.length, s.rh.length, `${level} ${s.name}: a chord a bar`);
        assert.ok(['3/4', '4/4', '6/8'].includes(sectionMeter(s)), `${level} ${s.name}: meter ${s.meter}`);
        if (s.bpmTo != null) assert.ok(s.bpmTo >= 40 && s.bpmTo <= 200, `${level} ${s.name}: speed to ${s.bpmTo}`);
        for (const [b, words] of Object.entries(s.marks || {})) assert.ok(Number(b) < s.rh.length && words && !/["—]/.test(words), `${level} ${s.name}: words "${words}" over bar ${b}`);
        for (const c of s.chords) assert.match(c, /^([A-G][#b]?(m|dim|aug|sus)?\d*(\/[A-G][#b]?)?)?$/, `${level} ${s.name}: chord ${c}`);
        for (const [b, words] of Object.entries(s.tempos || {})) assert.ok(Number(b) < s.rh.length && (Number(b) > 0 || s.joined) && words && !/["—%\n]/.test(words), `${level} ${s.name}: tempo words "${words}" on bar ${b}`);
        assert.ok(s.free === undefined || s.free === true, `${level} ${s.name}: free is true or left out`);
        assert.ok(s.perLine === undefined || [1, 2, 3, 4].includes(s.perLine), `${level} ${s.name}: perLine ${s.perLine}`);
        for (const hand of ['rh', 'lh']) {
          s[hand].forEach((text, b) => {
            const where = `${level} ${s.name} ${hand} bar ${b + 1} "${text}"`;
            const r = readAbcBar(text, sig, { concert: true });
            assert.deepEqual(r.errors, [], where);
            assert.ok(r.lengths.every((len) => Math.abs(len - barEighths(s)) < 1e-9), `${where}: ${r.lengths.join(' + ')} eighths in ${sectionMeter(s)}`);
            for (const e of r.events) for (const n of e.notes) assert.ok(n.midi >= 21 && n.midi <= 108, `${where}: ${n.midi} is on the piano`);
          });
        }
      }
      // every note joined up and on the keys, and every bar has something in it
      const notes = longNotes(id, level);
      const bars = longBars(id, level).length;
      const eighths = sections.reduce((sum, s) => sum + s.rh.length * barEighths(s), 0);
      assert.ok(notes.every((n) => n.len > 0 && n.midi >= 21 && n.midi <= 108));
      assert.ok(notes.every((n) => n.start + n.len <= eighths + 1e-9), 'no note runs past the end');
      assert.match(longFacts(id, level), /^\d+ parts · about \d+ min$/);
      // the score has every bar in both hands, the final bar line only at the end
      const abc = longAbc(id, level, { names: true, perLine: 4 });
      const barsIn = (voice) => abc.split('\n').filter((l) => l.startsWith(`[V:${voice}]`)).join(' ').split(/\|\]|\|\||\|/).length - 1;
      assert.deepEqual([barsIn('R'), barsIn('L')], [bars, bars], `${level}: every bar in both hands`);
      assert.equal(abc.split('|]').length - 1, 2, `${level}: the final bar line in each hand, once`);
      assert.ok(abc.trimEnd().endsWith('|]'));
      // each part's name (and speed, unless it is free); a joined section's speed (and its first
      // bar's tempo words); every other bar's tempo words
      const field = (s) => {
        const tempo = `${sectionMeter(s) === '6/8' ? '3/8' : '1/4'}=${s.bpm}`;
        const words = s.joined ? s.tempos?.[0] : s.name;
        if (s.free) return words ? `[Q:"${words}"]` : '';
        return words ? `[Q:"${words}" ${tempo}]` : `[Q:${tempo}]`;
      };
      const barWords = sections.reduce((n, s) => n + Object.keys(s.tempos || {}).filter((b) => Number(b) > 0).length, 0);
      assert.equal((abc.match(/\[Q:"/g) || []).length, sections.map(field).filter((f) => f.startsWith('[Q:"')).length + barWords, `${level}: each part's name and speed`);
      assert.equal((abc.match(/\[Q:/g) || []).length, sections.map(field).filter(Boolean).length + barWords, `${level}: each section's speed`);
      assert.match(abc, new RegExp(`^M:${sectionMeter(sections[0])}$`, 'm'), `${level}: the first part's meter`);
      sections.slice(1).forEach((s, k) => {
        const meter = sectionMeter(s) === sectionMeter(sections[k]) ? '' : `[M:${sectionMeter(s)}] `;
        const q = field(s);
        assert.ok(abc.includes(`[K:${s.key}] ${meter}${q ? `${q} ` : ''}`), `${level}: ${s.name} starts with its key, meter (when it changes) and speed`);
      });
      const changes = sections.filter((s, k) => k && sectionMeter(s) !== sectionMeter(sections[k - 1])).length;
      assert.equal((abc.match(/\[M:/g) || []).length, 2 * changes, `${level}: each meter change in both hands`);
      if (!sections.some((s) => s.lhClef)) {
        assert.equal((abc.match(/\[V:L\] \[K:/g) || []).length, sections.length - 1, 'the left hand changes key too');
        assert.ok(!/\[K:[^\]]*\]/.test(abc.split('\n').filter((l) => l.startsWith('[V:L]')).join('\n').replace(/\[K:[^\]]* clef=bass\]/g, '')), 'and keeps its bass clef');
      } else {
        // with clef changes: every key change in the left hand names its clef
        assert.ok(!/\[K:[^\]]*\]/.test(abc.split('\n').filter((l) => l.startsWith('[V:L]')).join('\n').replace(/\[K:[^\]]* clef=(bass|treble)\]/g, '')), 'the left hand names its clef at each change');
      }
      // the timeline has every bar, and the right length of each
      const { bars: starts } = longTimeline(id, level);
      assert.equal(starts.length, bars + 1);
      longBars(id, level).forEach((b, k) => close(starts[k + 1] - starts[k], b.length * (60 / b.beat) / b.bpm * (b.fermata ? FERMATA_HOLD : 1), `${level} bar ${k}`));
    }
  });
}

test('the Bubble Waltz concert piece: eight parts, about three minutes at hard', () => {
  const id = 'long:bg-ocean';
  assert.equal(LONG_PIECES[id].map, 'bg-ocean');
  assert.ok(longLevels(id).includes('hard'));
  assert.equal(longSections(id, 'hard').length, 8);
  assert.equal(longBars(id, 'hard').length, 93);
  assert.equal(longFacts(id, 'hard'), '8 parts · about 3 min');
  const keys = new Set(longSections(id, 'hard').map((s) => s.key));
  assert.ok(keys.has('Dm') && keys.has('Fm') && keys.has('Gm'));
});

test('the Forest Village concert piece: seven parts in 4/4 and 6/8, 90 bars at hard and medium, 84 at easy', () => {
  const id = 'long:bg-meadow';
  const p = LONG_PIECES[id];
  assert.equal(p.name, 'Forest Village/The Walk to the Oak');
  assert.equal(p.map, 'bg-meadow');
  assert.match(p.story, /^A long piece in seven parts: /);
  assert.deepEqual(CONCERT.map((x) => x.id).slice(0, 2), ['long:bg-ocean', id], 'the second concert piece, after the Bubble Waltz');
  assert.equal(CONCERT[1].parts, 7);
  assert.equal(CONCERT[1].tier, CONCERT_TIER);
  assert.deepEqual(longLevels(id), ['easy', 'medium', 'hard']);
  // medium keeps every bar of hard; easy is six bars shorter. Every level has the same parts
  // in the same meters and ends on the same rolled chord
  assert.deepEqual(longSections(id, 'medium').map((s) => s.rh.length), [9, 16, 6, 16, 10, 20, 13]);
  assert.deepEqual(longSections(id, 'easy').map((s) => s.rh.length), [8, 16, 6, 16, 8, 18, 12]);
  assert.equal(longBars(id, 'easy').length, 84);
  for (const level of ['easy', 'medium']) {
    assert.deepEqual(longSections(id, level).map((s) => s.name), longSections(id, 'hard').map((s) => s.name), level);
    assert.deepEqual(longSections(id, level).map(sectionMeter), ['4/4', '4/4', '4/4', '6/8', '4/4', '4/4', '4/4'], level);
    assert.deepEqual(longTimeline(id, level).notes.filter((n) => n.hand === 'rh').slice(-3).map((n) => n.midi), [84, 91, 96], `${level}: the last chord`);
  }
  assert.equal(longFacts(id, 'medium'), '7 parts · about 4 min');
  assert.equal(longFacts(id, 'easy'), '7 parts · about 3 min');
  const sections = longSections(id, 'hard');
  assert.deepEqual(sections.map((s) => s.name), ['Before Sunrise', 'Forest Village', 'The Path into the Woods', 'The Great Oak', 'Fireflies', 'Dance of the Lights', 'Home by Starlight']);
  assert.deepEqual(sections.map((s) => s.rh.length), [9, 16, 6, 16, 10, 20, 13]);
  assert.equal(longBars(id, 'hard').length, 90);
  assert.deepEqual(sections.map(sectionMeter), ['4/4', '4/4', '4/4', '6/8', '4/4', '4/4', '4/4']);
  assert.equal(sections[3].key, 'Ddor');
  // about three and a half minutes: "about 4 min"
  const { seconds } = longTimeline(id, 'hard');
  assert.ok(seconds > 205 && seconds < 220, `${seconds} seconds`);
  assert.equal(longFacts(id, 'hard'), '7 parts · about 4 min');
  // the path slows from 132 to 81 over all its bars; the coda from 132 to 66 over five
  [132, 121.8, 111.6, 101.4, 91.2, 81].forEach((bpm, k) => close(barBpm(sections[2], k), bpm, `the path's bar ${k}`));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 12].map((k) => barBpm(sections[6], k)), [132, 115.5, 99, 82.5, 66, 66, 66]);
  // the oak's song: a dotted quarter at 54, two to a bar
  const oak = longBars(id, 'hard').find((b) => b.section === 3);
  assert.deepEqual([oak.length, oak.beat, oak.bpm], [6, 3, 54]);
  // the last chord is rolled, from the lowest note up
  const last = longTimeline(id, 'hard').notes.filter((n) => n.hand === 'rh').slice(-3);
  assert.deepEqual(last.map((n) => n.midi), [84, 91, 96]);
  close(last[1].t - last[0].t, ROLL_STEP);
  close(last[2].t - last[0].t, 2 * ROLL_STEP);
  // the score: the meter changes to 6/8 for the oak and back, both hands
  const abc = longAbc(id, 'hard', { perLine: 4 });
  assert.match(abc, /^M:4\/4$/m);
  assert.ok(abc.includes('[V:R] [K:Ddor] [M:6/8] [Q:"The Great Oak" 3/8=54] !p! "Dm"F2A d2c'));
  assert.ok(abc.includes('[V:L] [K:Ddor clef=bass] [M:6/8] D,,A,,F, A,F,A,,'));
  assert.ok(abc.includes('[V:R] [K:C] [M:4/4] [Q:"Fireflies" 1/4=81] !pp! "^getting faster little by little""Gsus4"z4 .g z z2'));
  assert.ok(abc.includes('[V:L] [K:C clef=bass] [M:4/4] G,,2 D,2 [G,C]4'));
  assert.ok(abc.includes('!p! "F"[FA]4 "Fm"[F_A]4'), 'the second chord name in a bar, as written');
  assert.equal(longLeadSheet(id, 'hard').length, 7);
});

test('the Alaskan Fjord concert piece: seven parts in 4/4 (nine sections, two joined), 89 bars at every level', () => {
  const id = 'long:bg-fjord';
  const p = LONG_PIECES[id];
  assert.equal(p.name, 'Alaskan Fjord/Northern Lights');
  assert.equal(p.map, 'bg-fjord');
  assert.match(p.story, /^A long piece in seven parts: /);
  assert.deepEqual(CONCERT.map((x) => x.id), ['long:bg-ocean', 'long:bg-meadow', id], 'the third concert piece');
  assert.equal(CONCERT[2].parts, 7);
  assert.equal(CONCERT[2].tier, CONCERT_TIER);
  assert.deepEqual(longLevels(id), ['easy', 'medium', 'hard']);
  const sections = longSections(id, 'hard');
  assert.deepEqual(sections.map((s) => s.name), [
    'The dock', 'The dock, in time', 'Setting out', 'The open ocean', 'The storm', 'The storm breaks', 'The cove', 'The northern lights', 'The lighthouse',
  ]);
  assert.deepEqual(longParts(sections).map((s) => s.name), ['The dock', 'Setting out', 'The open ocean', 'The storm', 'The cove', 'The northern lights', 'The lighthouse']);
  // every level: the same sections and bars, all in 4/4, the dock free, two sections joined,
  // every bar at the same speed as hard's
  for (const level of ['easy', 'medium', 'hard']) {
    const parts = longSections(id, level);
    assert.deepEqual(parts.map((s) => s.name), sections.map((s) => s.name), level);
    assert.deepEqual(parts.map((s) => s.rh.length), [8, 9, 16, 16, 4, 10, 2, 16, 8], level);
    assert.equal(longBars(id, level).length, 89, level);
    assert.deepEqual(parts.map(sectionMeter), Array(9).fill('4/4'), level);
    assert.deepEqual(parts.map((s) => s.key), ['D', 'D', 'D', 'D', 'D', 'Dm', 'D', 'D', 'D'], level);
    assert.deepEqual(parts.map((s) => Boolean(s.joined)), [false, true, false, false, false, true, false, false, false], level);
    assert.deepEqual(parts.map((s) => Boolean(s.free)), [true, false, false, false, false, false, false, false, false], level);
    parts.forEach((s, k) => {
      if (s.speeds) assert.equal(s.speeds.length, s.rh.length, `${level} ${s.name}: a speed for every bar`);
      assert.deepEqual(s.rh.map((_, b) => barBpm(s, b)), sections[k].rh.map((_, b) => barBpm(sections[k], b)), `${level} ${s.name}`);
    });
    assert.equal(longFacts(id, level), '7 parts · about 3 min');
    assert.equal(longLeadSheet(id, level).length, 7, `${level}: the lead sheet names the parts`);
    // held: three bars of the dock, and the storm's last bar
    assert.deepEqual(longBars(id, level).map((b, k) => (b.fermata ? k : -1)).filter((k) => k >= 0), [0, 3, 7, 62], level);
  }
  // about three and a quarter minutes, the same at every level
  const seconds = (level) => longTimeline(id, level).seconds;
  assert.ok(seconds('hard') > 192 && seconds('hard') < 202, `${seconds('hard')} seconds`);
  close(seconds('medium'), seconds('hard'));
  close(seconds('easy'), seconds('hard'));
  // the speeds move bar by bar: the free dock, the rocking's rit., the ocean's accel., the storm
  // speeding up into the break at 126
  const part = (name) => sections.find((s) => s.name === name);
  assert.deepEqual(part('The dock').speeds, [141, 92, 128, 112, 128, 92, 128, 119]);
  assert.deepEqual([0, 6, 7, 8].map((k) => barBpm(part('The dock, in time'), k)), [112, 112, 100, 78]);
  assert.deepEqual([8, 9, 12, 15].map((k) => barBpm(part('The open ocean'), k)), [104, 105, 109, 112]);
  assert.deepEqual(part('The storm').speeds, [112, 116, 119, 123]);
  assert.equal(part('The storm breaks').bpm, 126);
  // it ends on a rolled D chord at hard and medium, from the lowest note up
  for (const level of ['medium', 'hard']) {
    const last = longTimeline(id, level).notes.filter((n) => n.hand === 'rh').slice(-2);
    assert.deepEqual(last.map((n) => n.midi), [81, 86], level);
    close(last[1].t - last[0].t, ROLL_STEP);
  }
  // the score: the free dock with no number, the joined parts with only their speed (and words),
  // tempo words, the left hand in treble for the rocking, triplets and grace notes
  const abc = longAbc(id, 'hard', { perLine: 4 });
  assert.match(abc, /^M:4\/4$/m);
  assert.ok(abc.includes('[V:R] [Q:"The dock"] !mp!"_freely, with pedal"!fermata!"D"[da]6 z2'), 'the first bar');
  assert.ok(abc.includes('[V:R] [K:D] [Q:"in time" 1/4=112] !p!"D"'));
  assert.ok(abc.includes('[V:R] [K:Dm] [Q:1/4=126] !f!"B♭"'));
  assert.ok(abc.includes('[Q:"rit."] ') && abc.includes('[Q:"poco a poco accel."] '));
  assert.ok(abc.includes('[V:L] [K:D clef=treble] '));
  assert.ok(abc.includes('"A7"{Aadc}[Acda]8-'));
  assert.ok(abc.includes('(3[Bg]ed'));
  for (const s of longParts(sections)) assert.equal(abc.split(`[Q:"${s.name}"`).length - 1, 1, `${s.name} named once`);
});

test('a silent bar and a held bar: a plain bar of rests keeps its time and its own speed', () => {
  const sections = [{ name: 'Helm', meter: '6/8', key: 'D', bpm: 108, speeds: [108, 108, 66], rh: ['d6', '!fermata!d6', 'z6'], lh: ['D,6', 'D,6', 'z6'], chords: ['D', 'D', 'D'] }];
  const bars = longBars('x', 'hard', sections);
  assert.deepEqual(bars.map((b) => b.fermata), [false, true, false]);
  assert.deepEqual(bars.map((b) => b.bpm), [108, 108, 66]);
  assert.deepEqual(bars[2].rh.events.concat(bars[2].lh.events).flatMap((e) => e.notes), [], 'the silent bar');
  const t = longTimeline('x', 'hard', sections);
  close(t.bars[2] - t.bars[1], (120 / 108) * FERMATA_HOLD, 'the held bar');
  close(t.bars[3] - t.bars[2], 120 / 66, 'the silent bar at its own speed');
  assert.ok(t.notes.every((n) => n.t < t.bars[2]), 'nothing sounds in it');
});

test('chord names: slash and seventh chords, flats and sharps as signs', () => {
  assert.equal(longChordLabel('Gm/Bb'), 'Gm/B♭');
  assert.equal(longChordLabel('Fm/Ab'), 'Fm/A♭');
  assert.equal(longChordLabel('D/F#'), 'D/F♯');
  assert.equal(longChordLabel('Eb/G'), 'E♭/G');
  assert.equal(longChordLabel('Bbm'), 'B♭m');
  assert.equal(longChordLabel('Cm6'), 'Cm6');
  assert.equal(longChordLabel('A7'), 'A7');
});

test('the score: names on the first voice, note names skip the second voice, naturals on a key change', () => {
  const sections = [
    { name: 'One', key: 'Gm', bpm: 90, rh: ['!p! D4 DE & B,6', 'G6'], lh: ['G,,6', 'G,,6'], chords: ['Gm', 'Eb/G'] },
    { name: 'Two', key: 'Dm', bpm: 100, rh: ['!fermata![FAd]6'], lh: ['D,6'], chords: ['Dm'] },
  ];
  const abc = longAbc('x', 'hard', { names: true, perLine: 4 }, sections);
  assert.ok(abc.includes('[V:R] [Q:"One" 1/4=90] !p! "Gm"D4 DE & B,6 | "E♭/G"G6 ||'), abc);
  assert.ok(abc.includes('w: D D E♭ * | G'), 'the second voice\'s note gets no name');
  assert.ok(abc.includes('[V:R] [K:Dm] [Q:"Two" 1/4=100] !fermata!"Dm"[FAd]6 |]'));
  assert.ok(abc.includes('[V:L] [K:Dm =e clef=bass] D,6 |]'), 'the bass staff shows the E flat going');
  assert.match(abc, /^K:Gm$/m);
  assert.deepEqual(cancels('Fm', 'Gm'), ['=a', '=d']);
  assert.deepEqual(cancels('Dm', 'Fm'), []);
  assert.deepEqual(cancels('D', 'C'), ['=f', '=c']);
  // the plain lead sheet, for when abcjs can't load
  const lead = longLeadSheet('long:bg-ocean', longLevels('long:bg-ocean')[0]);
  assert.equal(lead.length, 8);
  assert.deepEqual(lead.flatMap((s) => s.bars.map((b) => b.n)), [...Array(lead.reduce((n, s) => n + s.bars.length, 0)).keys()], 'bars numbered through the piece');
});

test('the score: meter changes in both hands, a 6/8 speed in dotted quarters, words over bars, short notes and a rolled chord', () => {
  const sections = [
    { name: 'One', meter: '4/4', key: 'C', bpm: 100, marks: { 1: 'with pedal' }, rh: ['!p! c8', '.c2 .[ce]2 g4'], lh: ['C,8', 'C,8'], chords: ['C', 'C'] },
    { name: 'Two', meter: '4/4', key: 'C', bpm: 90, rh: ['c8'], lh: ['C,8'], chords: ['C'] },
    { name: 'Three', meter: '6/8', key: 'Ddor', bpm: 54, rh: ['F2A d2c'], lh: ['D,6'], chords: ['Dm'] },
    { name: 'Four', key: 'Dm', bpm: 80, rh: ['d6'], lh: ['D,6'], chords: ['Dm'] },
    { name: 'Five', meter: '4/4', key: 'C', bpm: 81, marks: { 0: 'slowing' }, rh: ['z2 !arpeggio![CEG]6'], lh: ['C,8'], chords: ['C'] },
  ];
  const abc = longAbc('x', 'hard', { perLine: 4, names: true }, sections);
  assert.match(abc, /^M:4\/4$/m, 'the first part\'s meter in the head');
  assert.ok(abc.includes('[V:R] [Q:"One" 1/4=100] !p! "C"c8 | "^with pedal""C".c2 .[ce]2 g4 ||'), 'the words over their bar, with the chord name before the staccato dot');
  assert.ok(abc.includes('\nw: C | C E G\n'), 'note names as before');
  assert.ok(abc.includes('[V:R] [K:C] [Q:"Two" 1/4=90] "C"c8 ||'), 'no meter when it stays the same');
  assert.ok(abc.includes('[V:R] [K:Ddor] [M:6/8] [Q:"Three" 3/8=54] "Dm"F2A d2c ||'));
  assert.ok(abc.includes('[V:L] [K:Ddor clef=bass] [M:6/8] D,6 ||'));
  assert.ok(abc.includes('[V:R] [K:Dm] [M:3/4] [Q:"Four" 1/4=80] "Dm"d6 ||'), 'a part with no meter is in 3/4');
  assert.ok(abc.includes('[V:L] [K:Dm clef=bass] [M:3/4] D,6 ||'));
  assert.ok(abc.includes('[V:R] [K:C] [M:4/4] [Q:"Five" 1/4=81] "^slowing""C"z2 !arpeggio![CEG]6 |]'));
  assert.equal((abc.match(/\[M:/g) || []).length, 6, 'three changes, each in both hands');
  // a piece in 3/4 all through says nothing more than it did
  const waltz = longAbc('x', 'hard', {}, [{ name: 'W', key: 'C', bpm: 90, rh: ['c6'], lh: ['C,6'], chords: ['C'] }, { name: 'X', key: 'C', bpm: 90, rh: ['c6'], lh: ['C,6'], chords: ['C'] }]);
  assert.match(waltz, /^M:3\/4$/m);
  assert.ok(!waltz.includes('[M:') && !waltz.includes('"^'));
});

test('the level shown: the one picked when written, else the easiest written', () => {
  const id = 'long:bg-ocean';
  const have = longLevels(id);
  for (const l of LEVELS) assert.equal(longLevel(id, l), have.includes(l) ? l : have[0]);
  assert.equal(longLevel(id, 'nonsense'), have[0]);
  assert.equal(longLevel('bg-meadow', 'easy'), null, 'a song is not a concert piece');
});

// ---------- opening and buying ----------

test('the upright piano opens the concert pieces; a treasure map doesn\'t', () => {
  assert.equal(CONCERT_TIER, 2);
  assert.deepEqual(CONCERT.map((p) => p.id), Object.keys(LONG_PIECES));
  const all = new Set(['bg-ocean', 'bg-meadow']);
  for (const tier of [0, 1]) assert.ok(concertBookFor(tier).every((p) => !p.open && !p.bought), `tier ${tier}: closed`);
  for (const tier of [2, 3]) assert.ok(concertBookFor(tier).every((p) => p.open && !p.secret), `tier ${tier}: open`);
  assert.ok(concertBookFor(1, ['song:bg-ocean']).every((p) => !p.open), 'owning the map song opens nothing');
  // the songs' songbook (the studio and the Note-o-Matic read it) has no concert piece
  assert.equal(SONGBOOK.length, 20);
  assert.ok(!songbookFor(3, all).some((p) => isLongPiece(p.id)));
  assert.ok(!shelfSongs(3, all).some((p) => isLongPiece(p.id)), 'the studio shelf leaves them out');
});

test('a concert piece is bought like any piece: once, for 20 coins', () => {
  const id = 'long:bg-ocean';
  const kid = { owned: ['song:bg-meadow'], spent: 0 };
  const pieceAt = (tier) => concertBookFor(tier, kid.owned).find((p) => p.id === id);
  assert.equal(songBuyCheck(pieceAt(1), 500), 'locked', 'the first piano: not yet');
  assert.equal(buySong(kid, pieceAt(1), 500), false);
  assert.equal(songBuyCheck(pieceAt(2), SONG_PRICE - 1), 'short');
  assert.equal(songBuyCheck(pieceAt(2), SONG_PRICE), 'ok');
  assert.equal(buySong(kid, pieceAt(2), 100), true);
  assert.deepEqual(kid.owned, ['song:bg-meadow', 'song:long:bg-ocean']);
  assert.equal(songItemId(id), 'song:long:bg-ocean');
  assert.equal(kid.spent, SONG_PRICE);
  assert.ok(songsBought(kid.owned).has(id));
  assert.equal(pieceAt(2).bought, true);
  assert.equal(songBuyCheck(pieceAt(2), 100), 'bought');
  assert.equal(buySong(kid, pieceAt(2), 100), false, 'never twice');
  assert.equal(kid.spent, SONG_PRICE);
  // it isn't a shop item: the wardrobe and furniture skip it
  assert.equal(itemById('song:long:bg-ocean'), undefined);
});

// ---------- when it sounds ----------

const timed = [
  { name: 'Slow', key: 'C', bpm: 60, rh: ['!p! c6', 'c4 d2-', '!fermata!d2 e4'], lh: ['C,6', 'C,6', 'C,6'], chords: ['C', 'C', 'C'] },
  { name: 'Quick', key: 'G', bpm: 120, rh: ['g6', '!ff! g6'], lh: ['!f! G,6', 'G,6'], chords: ['G', 'G'] },
];

test('each part at its own speed, a fermata bar held 1.7 times, tied notes joined', () => {
  const { bars, notes, seconds } = longTimeline('x', 'hard', timed);
  // 60 a minute: a bar of 3/4 is 3 seconds; the held bar 3 x 1.7; at 120 a bar is 1.5 seconds
  const want = [0, 3, 6, 6 + 3 * FERMATA_HOLD, 6 + 3 * FERMATA_HOLD + 1.5, 6 + 3 * FERMATA_HOLD + 3];
  want.forEach((t, i) => close(bars[i], t, `bar ${i}`));
  close(seconds, want[5]);
  const rh = notes.filter((n) => n.hand === 'rh');
  const d = rh.find((n) => n.midi === 74);
  close(d.t, 3 + 2, 'd starts on beat 3 of bar 2');
  close(d.dur, 1 + (2 / 6) * 3 * FERMATA_HOLD, 'and is held into the fermata bar, stretched there');
  const e = rh.find((n) => n.midi === 76);
  close(e.t, 6 + (2 / 6) * 3 * FERMATA_HOLD);
  close(e.dur, (4 / 6) * 3 * FERMATA_HOLD);
  const g = rh.filter((n) => n.midi === 79);
  close(g[0].t, want[3]);
  close(g[0].dur, 1.5, 'the quick part');
  // dynamics: from the mark on, across parts; the left hand's mark counts when the right has none
  assert.equal(rh[0].gain, DYNAMICS.p);
  assert.equal(g[0].gain, DYNAMICS.f, 'the f in the left hand of the quick part');
  assert.equal(g[1].gain, DYNAMICS.ff);
  assert.equal(DYNAMICS.mf, 1);
});

test('bar lengths and beats: eight eighths in 4/4, six in 3/4 and 6/8, whose beat is a dotted quarter', () => {
  assert.equal(barEighths({}), 6, 'no meter: 3/4');
  assert.equal(barEighths({ meter: '3/4' }), 6);
  assert.equal(barEighths({ meter: '4/4' }), 8);
  assert.equal(barEighths({ meter: '6/8' }), 6);
  assert.deepEqual([beatEighths({}), beatEighths({ meter: '4/4' }), beatEighths({ meter: '6/8' })], [2, 2, 3]);
  assert.throws(() => barEighths({ meter: '5/4' }));
  // at 60: a bar of 4/4 lasts 4 seconds, of 3/4 3, of 6/8 2 (a dotted quarter a second)
  const sections = [
    { name: 'A', meter: '4/4', key: 'C', bpm: 60, rh: ['c8', 'z4 d4'], lh: ['C,8', 'C,8'], chords: ['C', 'C'] },
    { name: 'B', meter: '6/8', key: 'C', bpm: 60, rh: ['e6', 'z3 f3'], lh: ['C,6', 'C,6'], chords: ['C', 'C'] },
    { name: 'C', key: 'C', bpm: 60, rh: ['g6'], lh: ['C,6'], chords: ['C'] },
  ];
  const bars = longBars('x', 'hard', sections);
  assert.deepEqual(bars.map((b) => [b.meter, b.length, b.beat, b.at]), [['4/4', 8, 2, 0], ['4/4', 8, 2, 8], ['6/8', 6, 3, 16], ['6/8', 6, 3, 22], ['3/4', 6, 2, 28]]);
  const rh = longNotes('x', 'hard', sections).filter((n) => n.hand === 'rh');
  assert.deepEqual(rh.map((n) => [n.midi, n.start, n.len]), [[72, 0, 8], [74, 12, 4], [76, 16, 6], [77, 25, 3], [79, 28, 6]]);
  const t = longTimeline('x', 'hard', sections);
  [0, 4, 8, 10, 12, 15].forEach((x, k) => close(t.bars[k], x, `bar ${k}`));
  const at = (midi) => t.notes.find((n) => n.midi === midi && n.hand === 'rh');
  close(at(74).t, 6, 'the d on beat 3 of the second 4/4 bar');
  close(at(74).dur, 2);
  close(at(77).t, 11, 'the f on the second beat of the 6/8 bar');
  close(at(77).dur, 1);
  close(at(79).dur, 3);
});

test('a speed that slides: a step a bar, over the whole part or over its first rampBars bars', () => {
  const part = (o) => ({ name: 'P', meter: '4/4', key: 'C', bpm: 120, bpmTo: 60, rh: Array(o.n).fill('c8'), lh: Array(o.n).fill('C,8'), chords: Array(o.n).fill('C'), ...o });
  // over all four bars: 120, 100, 80, 60 (a 4/4 bar lasts 240 / bpm seconds)
  const whole = part({ n: 4 });
  assert.deepEqual([0, 1, 2, 3].map((k) => barBpm(whole, k)), [120, 100, 80, 60]);
  const a = longTimeline('x', 'hard', [whole]);
  [0, 2, 4.4, 7.4, 11.4].forEach((x, k) => close(a.bars[k], x, `bar ${k}`));
  // over the first three bars of five: 120, 90, 60, then 60 on
  const ramped = part({ n: 5, rampBars: 3 });
  assert.deepEqual([0, 1, 2, 3, 4].map((k) => barBpm(ramped, k)), [120, 90, 60, 60, 60]);
  const b = longTimeline('x', 'hard', [ramped]);
  [0, 2, 2 + 8 / 3, 6 + 8 / 3, 10 + 8 / 3, 14 + 8 / 3].forEach((x, k) => close(b.bars[k], x, `bar ${k}`));
  // a note keeps its bar's speed all through
  const n = b.notes.find((x) => x.hand === 'rh' && Math.abs(x.t - 2) < 1e-9);
  close(n.dur, 8 / 3);
  // rampBars longer than the part: over the whole part; a part of one bar keeps its bpm
  assert.equal(barBpm(part({ n: 4, rampBars: 9 }), 3), 60);
  assert.equal(barBpm(part({ n: 1 }), 0), 120);
  assert.equal(barBpm({ ...whole, bpmTo: undefined }, 3), 120, 'no slide');
  // in 6/8 the slide counts dotted quarters: at 40 a bar lasts 3 seconds
  const slow = part({ n: 2, meter: '6/8', bpm: 60, bpmTo: 40, rh: ['c6', 'c6'], lh: ['C,6', 'C,6'], chords: ['C', 'C'] });

test('a speed for every bar: speeds wins over the part\'s own speed, bar by bar', () => {
  const part = { name: 'P', meter: '6/8', key: 'C', bpm: 60, speeds: [60, 60, 80, 40], rh: Array(4).fill('c6'), lh: Array(4).fill('C,6'), chords: Array(4).fill('C') };
  assert.deepEqual([0, 1, 2, 3].map((k) => barBpm(part, k)), [60, 60, 80, 40]);
  // a 6/8 bar lasts 120 / bpm seconds: 2, 2, 1.5 and 3
  const t = longTimeline('x', 'hard', [part]);
  [0, 2, 4, 5.5, 8.5].forEach((x, k) => close(t.bars[k], x, `bar ${k}`));
  // a note keeps its bar's speed, and a held bar is held at its own speed
  close(t.notes.find((n) => n.hand === 'rh' && Math.abs(n.t - 4) < 1e-9).dur, 1.5);
  const held = { ...part, rh: ['c6', 'c6', '!fermata!c6', 'c6'] };
  close(longTimeline('x', 'hard', [held]).bars[3], 4 + 1.5 * FERMATA_HOLD);
  // a bar without a speed of its own (none written, or the list is short) keeps the part's
  assert.equal(barBpm({ ...part, speeds: [60, 60] }, 3), 60);
  assert.equal(barBpm({ ...part, speeds: undefined }, 2), 60);
});
  close(longTimeline('x', 'hard', [slow]).seconds, 2 + 3);
});

test('short notes sound for 45% of their length; a rolled chord starts 0.09 s a note from the lowest', () => {
  const r = readAbcBar('.c2 .[ce]2 g2 !arpeggio![ecG]2', C);
  assert.deepEqual(r.events.map((e) => [Boolean(e.short), Boolean(e.roll)]), [[true, false], [true, false], [false, false], [false, true]]);
  assert.deepEqual(r.events.map((e) => [e.from, e.col]), [[0, 1], [4, 5], [11, 11], [14, 24]], 'from: where its own marks start');
  assert.deepEqual(r.lengths, [8]);
  assert.equal(SHORT, 0.45);
  assert.equal(ROLL_STEP, 0.09);
  const sections = [{ name: 'P', meter: '4/4', key: 'C', bpm: 60, rh: ['.c2 .[ce]2 g2 !arpeggio![ecG]2'], lh: ['C,8'], chords: ['C'] }];
  const rh = longNotes('x', 'hard', sections).filter((n) => n.hand === 'rh');
  assert.deepEqual(rh.map((n) => [n.midi, n.start, n.len, n.roll]), [[72, 0, 0.9, undefined], [72, 2, 0.9, undefined], [76, 2, 0.9, undefined], [79, 4, 2, undefined], [67, 6, 2, 0], [72, 6, 2, 1], [76, 6, 2, 2]]);
  const t = longTimeline('x', 'hard', sections).notes.filter((n) => n.hand === 'rh');
  close(t[0].dur, 0.45, 'an eighth is half a second at 60: a short quarter sounds 0.45 s');
  const rolled = t.slice(-3);
  rolled.forEach((n, k) => { close(n.t, 3 + k * ROLL_STEP, `rolled note ${k}`); close(n.dur, 1, 'each as long as written'); });
  // a short note tied on stops short, as on the reference page: the tie isn't taken up
  const tied = longNotes('x', 'hard', [{ ...sections[0], rh: ['.c4- c4'] }]).filter((n) => n.hand === 'rh');
  assert.deepEqual(tied.map((n) => [n.start, n.len]), [[0, 1.8], [4, 4]]);
});

// ---------- triplets, grace notes, joined parts and the left hand's clef ----------

const D = signature('D');
const concert = { concert: true };

test('triplets: (3 makes the next three notes, chords or rests last two thirds of their length', () => {
  const r = readAbcBar('(3cde c4', C, concert);
  r.events.map((e) => e.len).forEach((len, k) => close(len, [2 / 3, 2 / 3, 2 / 3, 4][k], `note ${k}`));
  r.events.map((e) => e.start).forEach((x, k) => close(x, [0, 2 / 3, 4 / 3, 2][k], `start ${k}`));
  assert.deepEqual(r.errors, []);
  assert.ok(Math.abs(r.length - 6) < 1e-9, 'the bar still adds up');
  // quarters in a triplet, a chord and a rest among the three
  assert.deepEqual(readAbcBar('(3c2[ce]2z2 c2', C, concert).events.map((e) => +e.len.toFixed(6)), [1.333333, 1.333333, 1.333333, 2]);
  assert.deepEqual(midis(readAbcBar('(3c2[ce]2z2 c2', C, concert)), [[72], [72, 76], [], [72]]);
  // in two voices: each voice counts its own time, and a triplet in one leaves the other alone
  const two = readAbcBar('(3cde c4 & C6', C, concert);
  assert.deepEqual(two.events.map((e) => e.voice), [0, 0, 0, 0, 1]);
  assert.ok(two.lengths.every((len) => Math.abs(len - 6) < 1e-9), `${two.lengths}`);
  assert.equal(two.events[4].len, 6, 'the second voice is as written');
  const late = readAbcBar('c6 & C,4 (3C,E,G,', C, concert);
  close(late.lengths[1], 6);
  close(late.events[3].start, 4 + 2 / 3);
  // only (3, and only for the concert pieces: the songbook's other pieces can't play them
  assert.match(readAbcBar('(5cdefg c', C, concert).errors.join(), /triplets/);
  assert.match(readAbcBar('(3cde c6', C).errors.join(), /triplets/);
  assert.match(readAbcBar('c4 (3cd', C, concert).errors.join(), /three notes/);
  assert.match(readAbcBar('(3cd & c6', C, concert).errors.join(), /three notes/);
});

test('a tie out of a triplet is taken up by the next note, in the same bar or the next', () => {
  const r = readAbcBar('(3cde- e4', C, concert);
  assert.deepEqual(r.events.map((e) => e.tie), [false, false, true, false]);
  const sections = piece([{ rh: ['(3cde- e4', 'z4 (3gfe-', 'e6'], lh: ['C,6', 'C,6', 'C,6'], chords: ['C', 'C', 'C'] }]);
  const rh = longNotes('x', 'hard', sections).filter((n) => n.hand === 'rh');
  assert.deepEqual(rh.map((n) => n.midi), [72, 74, 76, 79, 77, 76]);
  close(rh[2].start, 4 / 3);
  close(rh[2].len, 2 / 3 + 4, 'the e is the triplet\'s third note held through the quarter');
  close(rh[5].start, 6 + 4 + 4 / 3);
  close(rh[5].len, 2 / 3 + 6, 'and over the bar line');
  // played: three eighths in the time of two (at 60 a quarter is a second)
  const t = longTimeline('x', 'hard', sections).notes.filter((n) => n.hand === 'rh');
  [0, 1 / 3, 2 / 3].forEach((x, k) => close(t[k].t, x, `triplet note ${k}`));
  close(t[1].dur, 1 / 3);
});

test('grace notes: {Aadc} gives the note or chord after it small notes with no time of their own', () => {
  const r = readAbcBar('{Aadc}[Acda]6', D, concert);
  assert.equal(r.events.length, 1);
  assert.deepEqual(r.events[0].grace.map((n) => n.midi), [69, 81, 74, 73], 'A4, A5, D5 and C sharp from the key, in the order written');
  assert.deepEqual(midis(r), [[69, 73, 74, 81]]);
  assert.deepEqual([r.events[0].from, r.events[0].col, r.events[0].len], [0, 6, 6], 'its marks start at the {');
  assert.deepEqual(r.errors, []);
  // lengths inside are skipped, accidentals hold for the rest of the bar, a plain note has none
  const b = readAbcBar('{^G2A/}A2 G2 c2', C, concert);
  assert.deepEqual(b.events[0].grace.map((n) => n.midi), [68, 69]);
  assert.deepEqual(midis(b), [[69], [68], [72]], 'the G is still sharp');
  assert.equal(b.events[1].grace, undefined);
  assert.deepEqual(b.lengths, [6]);
  // from is the earliest mark: a roll, then grace notes; a triplet's (3, then a staccato dot
  const both = readAbcBar('!arpeggio!{e}[ceg]6', C, concert).events[0];
  assert.deepEqual([both.from, both.roll, both.grace.length], [0, true, 1]);
  assert.equal(readAbcBar('"_rit."(3[Bg]ed e3 z', D, concert).events[0].from, 7, 'from the (3, after the words');
  assert.equal(readAbcBar('c2 (3.c.d.e c2', C, concert).events[1].from, 3);
  // only before a note or chord, and only for the concert pieces
  assert.match(readAbcBar('{c}z6', C, concert).errors.join(), /grace/);
  assert.match(readAbcBar('c6{c}', C, concert).errors.join(), /grace/);
  assert.match(readAbcBar('{c}c6', C).errors.join(), /grace/);
});

test('grace notes play one after another from the beat; a chord note on a grace note\'s pitch is that note held on', () => {
  // {Aadc}[Acda]6 in D: A4, A5, D5, C sharp 5, 0.09 s apart, all four ringing for the bar
  const held = piece([{ key: 'D', rh: ['{Aadc}[Acda]6'], lh: ['D,6'], chords: ['A'] }]);
  const rh = longNotes('x', 'hard', held).filter((n) => n.hand === 'rh');
  assert.deepEqual(rh.map((n) => [n.midi, n.start, n.len, n.roll]), [[69, 0, 6, 0], [73, 0, 6, 3], [74, 0, 6, 2], [81, 0, 6, 1]], 'none struck twice');
  const t = longTimeline('x', 'hard', held).notes.filter((n) => n.hand === 'rh').sort((a, b) => a.t - b.t);
  assert.deepEqual(t.map((n) => n.midi), [69, 81, 74, 73]);
  t.forEach((n, k) => { close(n.t, k * ROLL_STEP, `grace note ${k}`); close(n.dur, 3, 'as long as the bar'); });
  // grace notes the chord doesn't have sound short; the chord comes after the last of them
  const passing = piece([{ rh: ['{gf}[ce]6'], lh: ['C,6'], chords: ['C'] }]);
  const p = longNotes('x', 'hard', passing).filter((n) => n.hand === 'rh');
  assert.deepEqual(p.map((n) => [n.midi, n.len, n.roll]), [[72, 6, 2], [76, 6, 2], [77, GRACE_LEN, 1], [79, GRACE_LEN, 0]]);
  const pt = longTimeline('x', 'hard', passing).notes.filter((n) => n.hand === 'rh');
  close(pt.find((n) => n.midi === 79).t, 0);
  close(pt.find((n) => n.midi === 79).dur, 0.25, 'half an eighth: a quarter second at 60');
  close(pt.find((n) => n.midi === 77).t, ROLL_STEP);
  close(pt.find((n) => n.midi === 72).t, 2 * ROLL_STEP);
  close(pt.find((n) => n.midi === 76).dur, 3);
  // a rolled chord after grace notes: the held one on its turn, the others rolled after them
  const rolled = longNotes('x', 'hard', piece([{ rh: ['!arpeggio!{e}[ceg]6'], lh: ['C,6'], chords: ['C'] }])).filter((n) => n.hand === 'rh');
  assert.deepEqual(rolled.map((n) => [n.midi, n.roll]), [[72, 1], [76, 0], [79, 2]]);
  // a short chord after grace notes is short; the grace notes keep their length
  const short = longNotes('x', 'hard', piece([{ rh: ['{d}.c2 z4'], lh: ['C,6'], chords: ['C'] }])).filter((n) => n.hand === 'rh');
  assert.deepEqual(short.map((n) => [n.midi, n.len, n.roll]), [[72, 2 * SHORT, 1], [74, GRACE_LEN, 0]]);
});

test('the score: the chord name goes before a triplet, grace notes and words written in the bar', () => {
  const sections = [{ name: 'One', key: 'D', bpm: 90, marks: { 1: 'slower' }, rh: ['"_rit."(3[Bg]ed e3 z', '!mp!"_dim. e rit."{Aadc}[Aa]2 ^c\'4'], lh: ['A,6', 'A,6'], chords: ['A7', 'D'] }];
  const abc = longAbc('x', 'hard', { names: true }, sections);
  assert.ok(abc.includes('[V:R] [Q:"One" 1/4=90] "_rit.""A7"(3[Bg]ed e3 z | !mp!"_dim. e rit.""^slower""D"{Aadc}[Aa]2 ^c\'4 |]'), abc);
  assert.ok(abc.includes('w: G E D E | A C♯'), 'note names: one a note, none for the grace notes');
});

test('a joined section carries on the part before it: no name, only its speed, a single bar line before it, not a part', () => {
  const sections = [
    { name: 'The storm', meter: '6/8', key: 'Dm', bpm: 108, rh: ['d6', 'd6'], lh: ['D,6', 'D,6'], chords: ['Dm', 'Dm'] },
    { name: 'The storm', joined: true, meter: '6/8', key: 'Em', bpm: 126, rh: ['e6'], lh: ['E,6'], chords: ['Em'] },
    { name: 'The calm', key: 'C', bpm: 80, rh: ['c6'], lh: ['C,6'], chords: ['C'] },
    { name: 'The calm', joined: true, key: 'C', bpm: 60, rh: ['c6'], lh: ['C,6'], chords: ['C'] },
  ];
  const abc = longAbc('x', 'hard', { perLine: 4 }, sections);
  assert.ok(abc.includes('[V:R] [Q:"The storm" 3/8=108] "Dm"d6 | "Dm"d6 |\n'), abc);
  assert.ok(abc.includes('[V:L] D,6 | D,6 |\n'), 'a single bar line in both hands');
  assert.ok(abc.includes('[V:R] [K:Em] [Q:3/8=126] "Em"e6 ||\n'), 'its key and speed, no name, on a new line');
  assert.ok(abc.includes('[V:L] [K:Em =b clef=bass] E,6 ||\n'));
  assert.ok(abc.includes('[V:R] [K:C] [M:3/4] [Q:"The calm" 1/4=80] "C"c6 |\n'));
  assert.ok(abc.includes('[V:R] [K:C] [Q:1/4=60] "C"c6 |]\n'));
  assert.equal((abc.match(/\|\|/g) || []).length, 2, 'a double bar line only where a part ends');
  assert.equal((abc.match(/The storm/g) || []).length, 1);
  // two parts, not four: in the facts, the lead sheet and longParts (the songbook's count)
  assert.deepEqual(longParts(sections).map((s) => s.name), ['The storm', 'The calm']);
  assert.match(longFacts('x', 'hard', sections), /^2 parts · about \d+ min$/);
  const lead = longLeadSheet('x', 'hard', sections);
  assert.deepEqual(lead.map((s) => [s.name, s.bars.map((b) => b.n)]), [['The storm', [0, 1, 2]], ['The calm', [3, 4]]]);
  // everything else treats it as a section of its own: its bars, speed and key
  const bars = longBars('x', 'hard', sections);
  assert.deepEqual(bars.map((b) => [b.section, b.key, b.bpm]), [[0, 'Dm', 108], [0, 'Dm', 108], [1, 'Em', 126], [2, 'C', 80], [3, 'C', 60]]);
  close(longTimeline('x', 'hard', sections).bars[3] - longTimeline('x', 'hard', sections).bars[2], 120 / 126);
  // the songbook's own count leaves joined sections out too
  for (const p of CONCERT) assert.equal(p.parts, longParts(longSections(p.id, longLevels(p.id)[0])).length);
});

test('the left hand\'s clef: bass at each section\'s start, changed from a bar on by lhClef, restated on every line', () => {
  const sections = [
    { name: 'One', key: 'D', bpm: 90, lhClef: { 0: 'treble', 1: 'bass' }, rh: ['d6', 'd6'], lh: ['D6', 'D,6'], chords: ['D', 'D'] },
    { name: 'Two', key: 'D', bpm: 90, lhClef: { 1: 'treble', 4: 'bass' }, rh: Array(6).fill('d6'), lh: ['A,6', 'a6', 'a6', 'a6', 'A,6', 'A,6'], chords: Array(6).fill('D') },
    { name: 'Three', key: 'G', bpm: 90, lhClef: { 1: 'treble' }, rh: ['g6', 'g6'], lh: ['G,6', 'G6'], chords: ['G', 'G'] },
    { name: 'Four', key: 'G', bpm: 90, rh: ['g6'], lh: ['G,6'], chords: ['G'] },
  ];
  const left = longAbc('x', 'hard', { perLine: 2 }, sections).split('\n').filter((l) => l.startsWith('[V:L]'));
  assert.deepEqual(left, [
    '[V:L] [K:D clef=treble] D6 | [K:D clef=bass] D,6 ||', // a first section can start in treble
    '[V:L] [K:D clef=bass] A,6 | [K:D clef=treble] a6 |', // the change before its bar
    '[V:L] [K:D clef=treble] a6 | a6 |', // restated on the next line (abcjs starts each line in bass)
    '[V:L] A,6 | A,6 ||', // back to bass from a line's start: nothing to write
    '[V:L] [K:G =c clef=bass] G,6 | [K:G clef=treble] G6 ||',
    '[V:L] [K:G clef=bass] G,6 |]', // the next section starts in bass again
  ]);
  // the right hand and the playing don't change
  const plain = sections.map(({ lhClef, ...s }) => s);
  assert.deepEqual(longAbc('x', 'hard', { perLine: 2 }, sections).split('\n').filter((l) => !l.startsWith('[V:L]')), longAbc('x', 'hard', { perLine: 2 }, plain).split('\n').filter((l) => !l.startsWith('[V:L]')));
  assert.deepEqual(longTimeline('x', 'hard', sections), longTimeline('x', 'hard', plain));
});

test('tempo words: [Q:"rit."] before their bar, in a joined section\'s first bar with its speed; no change to playing', () => {
  const sections = [
    { name: 'One', key: 'C', bpm: 100, marks: { 3: 'softly' }, tempos: { 2: 'rit.', 3: 'a tempo' }, rh: ['c6', 'd6', 'e6', 'f6'], lh: Array(4).fill('C,6'), chords: ['C', 'G', 'C', 'F'] },
    { name: 'One', joined: true, key: 'C', bpm: 112, tempos: { 0: 'in time' }, rh: ['g6'], lh: ['C,6'], chords: ['C'] },
  ];
  const abc = longAbc('x', 'hard', { perLine: 2 }, sections);
  assert.ok(abc.includes('[V:R] [Q:"One" 1/4=100] "C"c6 | "G"d6 |\n'), abc);
  assert.ok(abc.includes('[V:R] [Q:"rit."] "C"e6 | [Q:"a tempo"] "^softly""F"f6 |\n'), 'at a line start and mid-line, before the words and the chord name');
  assert.ok(abc.includes('[V:R] [K:C] [Q:"in time" 1/4=112] "C"g6 |]\n'), 'joined: with its speed');
  assert.ok(!abc.split('\n').some((l) => l.startsWith('[V:L]') && l.includes('[Q:')), 'in the right hand only');
  const plain = sections.map(({ tempos, ...x }) => x);
  assert.deepEqual(longTimeline('x', 'hard', sections), longTimeline('x', 'hard', plain));
});

test('a free section: its name with no metronome number, its speeds still playing', () => {
  const dock = { name: 'The dock', free: true, key: 'C', bpm: 141, speeds: [141, 70], rh: ['c6', 'd6'], lh: ['C,6', 'C,6'], chords: ['C', 'G'] };
  const abc = longAbc('x', 'hard', {}, [dock]);
  assert.ok(abc.includes('[V:R] [Q:"The dock"] "C"c6 | "G"d6 |]'), abc);
  assert.ok(!abc.includes('141'));
  const t = longTimeline('x', 'hard', [dock]);
  [0, 6 / 141 * 60 / 2, 6 / 141 * 60 / 2 + 6 / 70 * 60 / 2].forEach((x, k) => close(t.bars[k], x, `bar ${k}`));
  // joined and free: no tempo field at all, or only its words
  const on = { ...dock, name: 'The dock', joined: true, free: true, bpm: 90, speeds: undefined };
  const two = longAbc('x', 'hard', {}, [{ ...dock, free: undefined }, on]);
  assert.ok(two.includes('[V:R] [Q:"The dock" 1/4=141] "C"c6 | "G"d6 |\n'));
  assert.ok(two.includes('[V:R] [K:C] "C"c6 | "G"d6 |]'), two);
  assert.ok(longAbc('x', 'hard', {}, [dock, { ...on, tempos: { 0: 'freely' } }]).includes('[V:R] [K:C] [Q:"freely"] "C"c6'));
});

test('a section\'s own perLine: at most that many bars on its lines, the others as before', () => {
  const part = (name, n, o = {}) => ({ name, key: 'C', bpm: 90, rh: Array(n).fill('c6'), lh: Array(n).fill('C,6'), chords: Array(n).fill('C'), ...o });
  const abc = longAbc('x', 'hard', { perLine: 4 }, [part('A', 4), part('B', 4, { perLine: 2 }), part('C', 4, { perLine: 9 })]);
  const right = abc.split('\n').filter((l) => l.startsWith('[V:R]')).map((l) => l.split(/\|\]|\|\||\|/).length - 1);
  assert.deepEqual(right, [4, 2, 2, 4]);
  const narrow = longAbc('x', 'hard', { perLine: 1 }, [part('B', 2, { perLine: 3 })]);
  assert.equal(narrow.split('\n').filter((l) => l.startsWith('[V:R]')).length, 2, 'never more than o.perLine');
});

test('a bar whose chord name is \'\' gets none: its words still go in', () => {
  const sections = [{ name: 'P', key: 'C', bpm: 90, marks: { 1: 'softly' }, rh: ['c6', '.d6', 'e6'], lh: Array(3).fill('C,6'), chords: ['C', '', ''] }];
  const abc = longAbc('x', 'hard', {}, sections);
  assert.ok(abc.includes('[V:R] [Q:"P" 1/4=90] "C"c6 | "^softly".d6 | e6 |]'), abc);
  assert.ok(!abc.includes('""'));
  assert.deepEqual(longLeadSheet('x', 'hard', sections)[0].bars.map((b) => b.chord), ['C', '', '']);
  assert.deepEqual(longBars('x', 'hard', sections).map((b) => b.chord), ['C', '', '']);
});

test('which bar is playing, when the bars last different times', () => {
  const { bars } = longTimeline('x', 'hard', timed);
  assert.equal(barAt(bars, -0.1), -1, 'before the first note');
  assert.equal(barAt(bars, 0), 0);
  assert.equal(barAt(bars, 2.99), 0);
  assert.equal(barAt(bars, 3), 1);
  assert.equal(barAt(bars, 6 + 3 * FERMATA_HOLD - 0.01), 2, 'still the held bar');
  assert.equal(barAt(bars, 6 + 3 * FERMATA_HOLD + 0.01), 3);
  assert.equal(barAt(bars, 1e6), 4, 'past the end: the last bar');
  assert.equal(barAt([0, 1], 0.5), 0);
});

test('Listen plays a concert piece on the piano voice, louder and softer, and says which bar it\'s on', () => {
  played.length = 0;
  const { notes, bars } = longTimeline('x', 'hard', timed);
  const h = playTimeline(notes, { bars, tempo: 0.5 });
  const a = contexts[contexts.length - 1];
  a.currentTime = 1e6; // past the end: wait a turn for the rest to be scheduled
  return new Promise((resolve) => { setTimeout(resolve, 150); }).then(() => {
    // each note: a triangle and its octave, from t0 = 0.15, twice as long at half speed
    const starts = [...new Set(played.filter((o) => o.f > 0).map((o) => +(o.t - 0.15).toFixed(6)))].sort((x, y) => x - y);
    const want = [...new Set(notes.map((n) => +(n.t / 0.5).toFixed(6)))].sort((x, y) => x - y);
    assert.deepEqual(starts, want);
    assert.ok(h.done());
    a.currentTime = 0.15 + 4 / 0.5 * 0.5 * 2; // 4 seconds of the piece in, at half speed (8 s)
    assert.equal(h.bar(), 1);
    close(h.at(), 4);
    a.currentTime = 0;
    assert.equal(h.bar(), -1, 'before the start');
    h.stop();
    assert.ok(h.done());
  });
});

test('the medium and hard songs play as they did: their handle has no bar of its own', async () => {
  played.length = 0;
  for (const c of contexts) c.currentTime = 0;
  const h = playNotes([{ midi: 60, start: 0, len: 2, hand: 'rh' }, { midi: 48, start: 3, len: 1, hand: 'lh' }], { bpm: 120, beat: 6 });
  assert.equal(h.bar, undefined);
  assert.equal(h.steps, 6);
  close(h.step, 0.25);
  contexts[0].currentTime = 1e6;
  await new Promise((resolve) => { setTimeout(resolve, 150); });
  const t = [...new Set(played.filter((o) => o.f > 0).map((o) => +o.t.toFixed(9)))];
  assert.deepEqual(t, [0.15, 0.9], 'from 0.15 s, an eighth a quarter second');
  assert.ok(h.done());
  h.stop();
});
