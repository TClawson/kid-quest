// The map songs, one per map theme (keyed by background id). All original 16-bar loops.
// lead: one bar per line, one token per step (an eighth note). '-' holds, '.' rests.
// beat: steps a bar: 8 (4/4, when left out) or 6. Six steps are a waltz (3/4: three beats of
// two eighths) unless the song says meter: '6/8' (two beats of three eighths: it sways in two).
// bpm: quarter notes a minute in every meter: an eighth lasts 30 / bpm seconds. A 6/8 song's
// sheet music gives its speed in dotted quarters, bpm * 2 / 3 (songTempo), so pick a bpm that
// is a multiple of 3. The recording studio counts a 6/8 song in three, like a waltz.
// chords: one per bar ('F E': two that share the bar, see barChords). bass: [chord tone (0 root,
// 1 third, 2 fifth), octave] per step, or null.
// drums: one or more patterns (k kick, s snare, h hat, o open hat, t tom), split over the bars.
// key: the key the sheet music is written in ('C', 'Dm', 'Bb', 'Ddor' for D dorian): its key
// signature, and the key shown on the sheet music stand (sheetmusic.js) and in the studio.
// ending: { lead, chord }, one closing bar for the sheet music only. A loop that ends up in the
// air (on the chord that leads back to the start) goes round again in the game; on paper it
// needs a last bar that comes home.

/** Eighth notes in one beat of a song: 2 (a quarter note), or 3 in 6/8 (a dotted quarter). */
export const songBeat = (song) => (song?.meter === '6/8' ? 3 : 2);

/**
 * A song's speed as its sheet music gives it: { unit ('1/4', or '3/8' in 6/8), bpm (beats a
 * minute of that unit) }. The song's own bpm counts quarter notes in every meter.
 */
export const songTempo = (song) => (songBeat(song) === 3 ? { unit: '3/8', bpm: Math.round((song.bpm * 2) / 3) } : { unit: '1/4', bpm: song.bpm });

/**
 * A bar's chords, from its entry in a song's chords: 'F' is one chord all bar, 'F E' two that
 * share it evenly. Each gets a whole number of beats (beat: eighths a beat, songBeat), so two
 * can't share a waltz bar (three can: a beat each), and two share a 6/8 bar (three can't).
 * Returns [{ name, pos, len }] in steps (eighth notes).
 */
export function barChords(entry, steps = 8, beat = 2) {
  const names = entry.split(' ');
  const len = steps / names.length;
  if (names.length > 1 && len % beat) throw new Error(`the chords "${entry}" can't share a bar of ${steps / beat} beats evenly`);
  return names.map((name, k) => ({ name, pos: k * len, len }));
}

const R = 0; // chord root
const T = 1; // third
const F = 2; // fifth

export const SONGS = {
  // Forest Village: bright and bouncy, C major (the original map song)
  'bg-meadow': {
    name: 'Forest Village',
    key: 'C',
    bpm: 132,
    lead: [
      'E5 - G5 - C6 - B5 A5', 'G5 - E5 C5 A4 - C5 E5', 'F5 - A5 - C6 - A5 F5', 'G5 - - - D5 E5 F5 D5',
      'E5 - G5 - C6 - D6 E6', 'D6 - B5 - G5 - E5 G5', 'A5 G5 F5 A5 C6 - A5 -', 'B5 - D6 - G5 - . .',
      'A5 - . A5 C6 A5 F5 -', 'B5 - . B5 D6 B5 G5 -', 'G5 - B5 - E6 - D6 B5', 'C6 - - - A5 - E5 -',
      'F5 A5 C6 A5 F5 A5 C6 F6', 'G5 B5 D6 B5 G5 B5 D6 G6', 'E6 - D6 - C6 - G5 -', 'C6 - - - . . . .',
    ],
    chords: ['C', 'Am', 'F', 'G', 'C', 'Em', 'F', 'G', 'Dm', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'],
    arp: { from: 4 },
    bass: [[R, 2], null, [R, 3], null, [F, 2], null, [R, 3], [F, 2]],
    drums: [['k...k...', '..s...s.', 'h.h.h.h.'], ['k...k...', '..s...s.', 'hhhhhhhh'], ['k...k...', '......s.', 'h.h.h.h.'], ['k..kk...', '..s...s.', 'hhhhhhho']],
    fill: ['k...k...', '..s.s.ss', 'h.h.....'],
  },

  // Sunset Beach: a lazy island shuffle with a steel-drum lead, F major
  'bg-sunset': {
    name: 'Island Breeze',
    key: 'F',
    bpm: 112,
    swing: 0.22,
    leadWave: 'triangle',
    leadEnv: 'pluck',
    leadVol: 0.5,
    lead: [
      'C5 - A4 C5 F5 - E5 F5', 'D5 - - A4 F5 - D5 -', 'Bb4 - D5 G5 - F5 D5 Bb4', 'C5 - E5 G5 - - . .',
      'A5 - F5 A5 C6 - A5 F5', 'F5 - D5 F5 A5 - F5 D5', 'D5 - F5 Bb5 - A5 G5 F5', 'E5 - - - G5 - . .',
      'F5 - D5 - Bb4 - D5 F5', 'G5 - E5 - C5 - E5 G5', 'A5 - G5 E5 C5 - E5 G5', 'F5 - - - D5 - F5 A5',
      'Bb5 - A5 G5 D5 - G5 Bb5', 'A5 - G5 E5 C5 - D5 E5', 'F5 - C5 - A4 - C5 -', 'F5 - - - . . . .',
    ],
    chords: ['F', 'Dm', 'Gm', 'C', 'F', 'Dm', 'Bb', 'C', 'Bb', 'C', 'Am', 'Dm', 'Gm', 'C', 'F', 'F'],
    arp: { from: 8, wave: 'triangle', env: 'pluck', vol: 0.13 }, // a second steel drum, under the tune
    bass: [[R, 2], null, null, [F, 2], [R, 2], null, [F, 2], null],
    drums: [['k...k...', '...s..s.', 'h.h.h.h.'], ['k...k...', '...s..s.', 'h.hhh.hh'], ['k...k...', '...s..s.', 'h.hhh.hh', '.......t'], ['k...k...', '...s..s.', 'h.hhh.hh', '..t....t']],
    fill: ['k...k...', '...s....', 'h.hh....', '....t.tt'],
    drumVol: 0.8,
  },

  // Under the Sea: a slow, floaty waltz with an echo, D minor
  'bg-ocean': {
    name: 'Bubble Waltz',
    key: 'Dm',
    bpm: 100,
    beat: 6,
    leadWave: 'triangle',
    leadVol: 0.55,
    echo: 0.35,
    lead: [
      'A4 - D5 - F5 -', 'F5 - D5 - Bb4 -', 'A4 - C5 - F5 -', 'E5 - - - . .',
      'D5 - F5 - A5 -', 'Bb5 - A5 - F5 -', 'G5 - Bb5 - D6 -', 'C#6 - - - A5 -',
      'C6 - A5 - F5 -', 'G5 - E5 - C5 -', 'D5 - F5 - A5 C6', 'Bb5 - - - F5 -',
      'G5 - A5 - Bb5 -', 'A5 - G5 - E5 -', 'D5 - - - . .', 'E5 - C#5 - E5 -',
    ],
    chords: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Dm', 'A'],
    ending: { lead: 'D5 - - - - -', chord: 'Dm' },
    arp: { from: 4, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.04 },
    bass: [[R, 2, 2.5], null, null, null, [F, 2], null],
    drums: [['k.....', '......', '..h.h.']],
    fill: ['k.....', '......', '..h.o.'],
    drumVol: 0.6,
  },

  // Outer Space: a spacey sequencer loop with an echo, A minor
  'bg-space': {
    name: 'Moon Base',
    key: 'Am',
    bpm: 120,
    leadWave: 'pulse25',
    leadVol: 0.3,
    echo: 0.4,
    lead: [
      'A4 - - - E5 - - -', 'F5 - E5 - C5 - - -', 'G5 - - - E5 - C5 -', 'D5 - - - - - . .',
      'A5 - - - B5 - C6 -', 'A5 - - - F5 - - -', 'G5 - B5 - D6 - - -', 'B5 - - - - - . .',
      'C6 - B5 - A5 - F5 -', 'D6 - C6 - B5 - G5 -', 'E6 - - - C6 - A5 -', 'B5 - C6 - E6 - - -',
      'F6 - E6 - C6 - A5 -', 'G5 - B5 - D6 - - -', 'G#5 - - - B5 - - -', 'E6 - - - . . . .',
    ],
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'Em', 'F', 'G', 'Am', 'C', 'F', 'G', 'E', 'E'],
    ending: { lead: 'A5 - - - - - - -', chord: 'Am' },
    arp: { from: 4, wave: 'pulse12', octave: 4, vol: 0.06 },
    bass: [[R, 2], [R, 3], [R, 2], [R, 3], [R, 2], [R, 3], [R, 2], [R, 3]],
    drums: [['k.....k.', '........', 'h.h.h.h.'], ['k.....k.', '....s...', 'h.h.h.h.']],
    fill: ['k.......', '....t.tt', 'h.h.....'],
  },

  // Castle: a proud royal march with snare rolls, D major
  'bg-castle': {
    name: 'Royal March',
    key: 'D',
    bpm: 108,
    leadWave: 'square',
    leadVol: 0.3,
    lead: [
      'A4 - - D5 D5 - F#5 -', 'G5 - F#5 - E5 - D5 -', 'F#5 - - A5 A5 - F#5 -', 'E5 - - - A4 - . .',
      'D5 - F#5 - A5 - D6 -', 'B5 - - A5 G5 - B5 -', 'A5 - G5 - F#5 - E5 -', 'D5 - - - . . . .',
      'F#5 - - F#5 B5 - F#5 -', 'G5 - - B5 D6 - B5 -', 'A5 - - F#5 D5 - F#5 A5', 'E5 - - - C#5 - E5 -',
      'D6 - - B5 G5 - B5 D6', 'C#6 - - A5 E5 - A5 C#6', 'D6 - A5 - F#5 - A5 -', 'D6 - - - . . . .',
    ],
    chords: ['D', 'G', 'D', 'A', 'D', 'G', 'A', 'D', 'Bm', 'G', 'D', 'A', 'G', 'A', 'D', 'D'],
    arp: { from: 8, wave: 'pulse25', vol: 0.05, order: 'updown' },
    bass: [[R, 2], null, [F, 2], null, [R, 2], null, [F, 2], null],
    drums: [...Array(7).fill(['k...k...', 's.ss..s.', '........']), ['k...k...', 's.s.ssss', '........'], ...Array(8).fill(['k...k...', 's.ss..s.', '..h...h.'])],
    fill: ['k...k...', 's.s.ssss', '........'],
  },

  // Volcano Island: fast and fiery with pounding toms, E minor
  'bg-volcano': {
    name: 'Lava Run',
    key: 'Em',
    bpm: 150,
    leadWave: 'pulse25',
    leadVol: 0.32,
    lead: [
      'E5 - E5 G5 - E5 B5 -', 'C6 - B5 - G5 - E5 -', 'F#5 - F#5 A5 - F#5 D6 -', 'B5 - - - E5 - . .',
      'E5 - E5 G5 - E5 B5 -', 'C6 - B5 - C6 - E6 -', 'D6 - C6 - B5 - A5 -', 'B5 - - - D#5 - F#5 -',
      'G5 - E5 - G5 - C6 -', 'A5 - F#5 - A5 - D6 -', 'B5 - G5 - B5 - E6 -', 'E6 - D6 - B5 - G5 -',
      'C6 - - - E6 - C6 -', 'D6 - - - F#6 - D6 -', 'D#6 - - - B5 - F#5 -', 'B5 - A5 - G5 - F#5 -',
    ],
    chords: ['Em', 'C', 'D', 'Em', 'Em', 'C', 'D', 'B', 'C', 'D', 'Em', 'G', 'C', 'D', 'B', 'B'],
    ending: { lead: 'E5 - - - - - - -', chord: 'Em' },
    arp: { from: 8, wave: 'square', octave: 4, vol: 0.05 },
    bass: [[R, 2], [R, 2], [R, 3], [R, 2], [R, 2], [R, 3], [F, 1], [R, 2]],
    drums: [['k..k.k..', '..s...s.', 'h.h.h.h.'], ['k..k.k..', '..s...s.', 'hhhhhhhh'], ['k..k.k..', '..s...s.', 'hhhhhhhh', 't.....t.'], ['k..k.k.k', '..s...s.', 'hhhhhhho', 't..t..t.']],
    fill: ['k.......', '........', 'hhhhhhhh', '..t.tttt'],
  },

  // Rainforest: a bouncy marimba over jungle toms, A minor
  'bg-rainforest': {
    name: 'Jungle Drums',
    key: 'Am',
    bpm: 124,
    swing: 0.16,
    leadWave: 'triangle',
    leadEnv: 'pluck',
    leadVol: 0.55,
    lead: [
      'A4 - C5 E5 - D5 C5 A4', 'G4 - B4 D5 - C5 B4 G4', 'F4 A4 C5 F5 - E5 D5 C5', 'E5 - - - G#4 - B4 -',
      'A5 - G5 E5 - D5 E5 G5', 'F#5 - E5 D5 - A4 D5 F#5', 'F5 - E5 C5 - A4 C5 F5', 'E5 - - - . . B4 -',
      'C5 - E5 - A5 - G5 E5', 'D5 - G5 - B5 - A5 G5', 'C6 - A5 - F5 - A5 C6', 'B5 - G#5 - E5 - . .',
      'A5 C6 A5 E5 A5 C6 A5 E5', 'G5 B5 G5 D5 G5 B5 G5 D5', 'E5 G#5 B5 G#5 E5 G#5 B5 D6', 'A5 - - - . . . .',
    ],
    chords: ['Am', 'G', 'F', 'E', 'Am', 'D', 'F', 'E', 'Am', 'G', 'F', 'E', 'Am', 'G', 'E', 'Am'],
    arp: { from: 8, wave: 'pulse12', octave: 4, vol: 0.05 },
    bass: [[R, 2], null, [F, 1], [R, 2], null, [R, 2], [F, 1], null],
    drums: [['k..k..k.', '........', '........', '.t...t.t'], ['k..k..k.', '....s...', 'h.h.h.hh', '.t...t.t'], ['k..k..k.', '....s..s', 'h.h.h.hh', '.t.t.tt.'], ['k..k..k.', '....s..s', 'hhhhhhhh', '.tt.ttt.']],
    fill: ['k.......', '........', 'hhhhhhhh', 'tttt.ttt'],
    drumVol: 0.85,
  },

  // Rainbow Land: a skippy, sugary bounce with a bell lead, G major
  'bg-rainbow': {
    name: 'Candy Skip',
    key: 'G',
    bpm: 138,
    swing: 0.28,
    leadWave: 'pulse12',
    leadEnv: 'pluck',
    leadVol: 0.42,
    lead: [
      'D5 G5 B5 G5 D6 - B5 -', 'E5 G5 B5 G5 E6 - B5 -', 'C6 - E6 - D6 C6 B5 A5', 'A5 - - - F#5 - . .',
      'G5 - B5 - D6 - G6 -', 'E6 - D6 - B5 - G5 -', 'A5 - C6 - E6 - C6 -', 'D6 - - - . . . .',
      'E6 D6 C6 - G5 - C6 -', 'F#6 E6 D6 - A5 - D6 -', 'D6 - B5 - F#5 - B5 -', 'G5 - - - E5 - G5 -',
      'C6 - E6 - G6 - E6 -', 'F#6 - - D6 A5 - F#5 -', 'G5 - B5 - D6 - B5 -', 'G5 - - - . . . .',
    ],
    chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'Am', 'D', 'C', 'D', 'Bm', 'Em', 'C', 'D', 'G', 'G'],
    arp: { from: 4, wave: 'triangle', octave: 5, order: 'updown', vol: 0.12 },
    bass: [[R, 2], null, [F, 2], null, [R, 3], null, [F, 2], [T, 2]],
    drums: [['k...k...', '..s...s.', 'h.h.h.h.'], ['k...k...', '..s...s.', 'hhhhhhhh'], ['k...k...', '........', 'hhhhhhhh', '..t...t.'], ['k...k..k', '..s...s.', 'hhhhhhhh']],
    fill: ['k...k...', '......ss', 'hhhh....', '....tt..'],
    drumVol: 0.8,
  },

  // Golden Galaxy: slow, shimmering and grand, G major with a dreamy lift
  'bg-galaxy': {
    name: 'Golden Stars',
    key: 'G',
    bpm: 96,
    leadWave: 'pulse25',
    leadVol: 0.28,
    echo: 0.45,
    lead: [
      'E5 - - - G5 - C6 -', 'F#5 - - - A5 - D6 -', 'E6 - - - D6 - C6 -', 'D6 - - - - - . .',
      'B5 - - - G5 - E5 -', 'F#5 - - - D5 - B4 -', 'C5 - E5 - G5 - C6 -', 'A5 - - - - - . .',
      'G5 - C6 - E6 - - -', 'F#6 - - - D6 - A5 -', 'B5 - D6 - F#6 - - -', 'E6 - - - B5 - G5 -',
      'A5 - C6 - E6 - - -', 'D6 - - - F#6 - A6 -', 'G6 - - - D6 - B5 -', 'G5 - - - . . . .',
    ],
    chords: ['C', 'D', 'C', 'D', 'Em', 'Bm', 'C', 'D', 'C', 'D', 'Bm', 'Em', 'Am', 'D', 'G', 'G'],
    arp: { from: 4, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.05 }, // the sparkle waits for the tune's second line
    bass: [[R, 2, 3.5], null, null, null, [F, 2, 3.5], null, null, null],
    drums: [['........', '........', '..h...h.'], ['k.......', '........', '..h...h.'], ['k.......', '....s...', '..h...h.'], ['k.....k.', '....s...', '..h.h.h.']],
    fill: ['k.......', '....s...', '..h.....', '......tt'],
    drumVol: 0.6,
  },

  // Alaskan Fjord, in 6/8: the walk's tune from the map's concert piece (D major, with a
  // borrowed C in bar 7), then the sea otters' game over chords that climb by step. The otters
  // end in the air on G; on paper one long D brings it home.
  'bg-fjord': {
    name: 'Alaskan Fjord',
    key: 'D',
    bpm: 112,
    leadVol: 0.3,
    lead: [
      'F#5 - - C#6 D6 - A5 -', 'D5 - F#5 - B5 - - -', 'G5 - - G5 B5 - D6 -', 'C#6 - - B5 A5 F#5 E5 D5',
      'A4 - - A4 F#5 E5 D5 -', 'A5 - - - C#5 - C#5 -', 'B4 C5 D5 - C6 B5 G5 -', 'A5 - B5 - - - - -',
      'G4 B4 D5 B5 A5 G5 E5 D5', 'E5 - G5 - B5 - - -', 'C6 B5 G5 - A5 G5 E5 -', 'G5 - E5 - C#5 - A4 E4',
      'F#4 - - C#5 D5 - A4 -', 'D4 - F#4 - B4 - - -', 'B3 C4 D4 - C5 B4 G4 -', 'A4 - D4 - - - - -',
    ],
    chords: ['D', 'Bm', 'Em', 'A', 'F#m', 'A', 'C', 'Bm', 'G', 'Em', 'C', 'A', 'D', 'Bm', 'C', 'D'],
    ending: { lead: 'D5 - - - - - - -', chord: 'D' },
    arp: { from: 4, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.03 }, // the snow starts to fall
    bass: [[R, 2, 3.5], null, null, null, [F, 2, 3.5], null, null, null],
    drums: [['k.......', '........', '..h...h.'], ['k.......', '........', 'h...h...'], ['........', '........', '..h...h.'], ['k...k...', '........', 'h.h.h.h.']],
    fill: ['k.......', '........', 'h.h.o...'],
    drumVol: 0.7,
  },
};

// Short songs for the secret shows (see mapshow.js): five bars, about 8 seconds, played
// once over the map song (which goes quiet meanwhile). Same format as SONGS.
export const SHOW_SONGS = {
  // the Great Oak: twinkly and magical, fireflies everywhere
  'bg-meadow': {
    name: 'Great Oak Lights', key: 'C',
    bpm: 150, echo: 0.35,
    lead: ['C6 G5 E6 G5 C6 G5 E6 G5', 'D6 A5 F6 A5 D6 A5 F6 A5', 'E6 C6 G6 C6 E6 - D6 C6', 'B5 G5 D6 G5 B5 - C6 D6', 'C6 - G6 - C7 - - -'],
    chords: ['C', 'Dm', 'C', 'G', 'C'],
    arp: { from: 0, octave: 5, vol: 0.05 },
    bass: [[R, 2], null, [F, 2], null, [R, 2], null, [R, 3], null],
    drums: [['k.......', '....s...', 'h.h.h.h.']],
    fill: ['k...k...', '........', 'h.h.o...'],
  },
  // the ghost pirate ship: a spooky sea shanty in D minor
  'bg-sunset': {
    name: 'Ghost Ship Shanty', key: 'Dm',
    bpm: 150, swing: 0.2,
    lead: ['D5 - A4 D5 F5 - E5 D5', 'C5 - G4 C5 E5 - D5 C5', 'Bb4 - D5 F5 A5 - G5 F5', 'A5 - C#5 E5 A5 - . .', 'D6 - A5 - D5 - - -'],
    chords: ['Dm', 'C', 'Bb', 'A', 'Dm'],
    arp: { from: 1, wave: 'pulse12', octave: 4, vol: 0.045 },
    bass: [[R, 2], null, [F, 1], [R, 2], null, [F, 1], [R, 2], null],
    drums: [['k..k..k.', '...s...s', 'h.hh.hh.']],
    fill: ['k.k.k...', '....s...', '....o...'],
  },
  // the Kraken: low and mysterious, then a big splash, E minor
  'bg-ocean': {
    name: 'The Kraken Wakes', key: 'Em',
    bpm: 140,
    leadWave: 'triangle', leadVol: 0.55,
    lead: ['E4 - - G4 - - B4 -', 'C5 - - B4 - - G4 -', 'E4 - - G4 - - B4 -', 'D#5 - - F#5 - - B5 -', 'E5 - B4 - E6 - - -'],
    chords: ['Em', 'C', 'Em', 'B', 'Em'],
    arp: { from: 2, wave: 'triangle', octave: 3, vol: 0.1 },
    bass: [[R, 2], null, null, [R, 2], null, null, [F, 2], null],
    drums: [['t.....t.', '...k....', '........'], ['k.t.k.t.', '....s...', 'hhhhhhhh']],
    fill: ['k.t.k...', '....s...', 'hhhho...'],
  },
  // the moon worm roller coaster: bouncy and fast
  'bg-space': {
    name: 'Moon Worm Coaster', key: 'G',
    bpm: 168,
    lead: ['G5 B5 D6 G6 F#6 D6 B5 A5', 'G5 B5 D6 G6 A6 G6 F#6 E6', 'C6 E6 G6 E6 D6 F#6 A6 F#6', 'G6 - D6 - B5 - G5 -', 'G5 B5 D6 G6 - - - -'],
    chords: ['G', 'G', 'C', 'G', 'G'],
    arp: { from: 0, octave: 4, order: 'updown', vol: 0.06 },
    bass: [[R, 2], [R, 3], [F, 2], [R, 3], [R, 2], [R, 3], [F, 2], [R, 3]],
    drums: [['k...k...', '..s...s.', 'hhhhhhhh']],
    fill: ['k..k....', '...s....', 'hhhh....'],
  },
  // the Dragon King: a royal fanfare in Bb
  'bg-castle': {
    name: 'Dragon King Fanfare', key: 'Bb',
    bpm: 132,
    lead: ['F5 - F5 F5 Bb5 - - -', 'C6 - C6 C6 D6 - Bb5 -', 'Eb6 - D6 - C6 - Bb5 -', 'C6 - - - F5 - . .', 'Bb5 - D6 - F6 - - -'],
    chords: ['Bb', 'F Bb', 'Eb', 'F', 'Bb'],
    arp: { from: 1, octave: 4, vol: 0.06 },
    bass: [[R, 2], null, [R, 2], null, [F, 1], null, [R, 2], null],
    drums: [['k..k....', '....s...', '........'], ['k..k..k.', '....s.ss', 'hhhhhhhh']],
    fill: ['k.k.k...', '....s...', '....o...'],
  },
  // the phoenix: drums and fire, A minor
  'bg-volcano': {
    name: 'Phoenix Fire', key: 'Am',
    bpm: 156,
    lead: ['. . . . . . . .', 'A5 - - E5 A5 - C6 -', 'B5 - - G5 B5 - D6 -', 'C6 - B5 - A5 - G#5 -', 'A5 - E6 - A6 - - -'],
    chords: ['Am', 'Am', 'G', 'F E', 'Am'],
    arp: { from: 1, octave: 4, vol: 0.06 },
    bass: [[R, 2], [R, 2], null, [R, 2], [R, 3], null, [R, 2], null],
    drums: [['t.t.t.tt', 'k...k...', '........'], ['k.tkk.t.', '..s...s.', 'hhhhhhhh']],
    fill: ['k.tkk...', '..s.s...', 'hhhho...'],
  },
  // the rainbow slide: a happy gallop in G
  'bg-rainbow': {
    name: 'Rainbow Slide', key: 'G',
    bpm: 160, swing: 0.25,
    lead: ['D5 G5 B5 D6 B5 G5 B5 D6', 'E6 - D6 B5 C6 - A5 -', 'B5 G5 B5 D6 G6 - E6 -', 'D6 - C6 - B5 - A5 -', 'G5 B5 D6 G6 - - - -'],
    chords: ['G', 'C', 'G', 'D', 'G'],
    arp: { from: 0, octave: 5, vol: 0.05 },
    bass: [[R, 2, 1.8], null, null, [F, 2, 1.8], null, null, [R, 3], null],
    drums: [['k..k..k.', '...s...s', 'h.h.h.h.']],
    fill: ['k..k....', '...s....', 'h.h.....'],
  },
  // the space whale: slow and dreamy, F with a lift
  'bg-galaxy': {
    name: 'Star Whale Dream', key: 'F',
    bpm: 120, echo: 0.45,
    leadWave: 'triangle', leadVol: 0.55,
    lead: ['F5 - - - A5 - C6 -', 'B5 - - - G5 - - -', 'A5 - - - C6 - E6 -', 'D6 - - - B5 - - -', 'C6 - F6 - - - - -'],
    chords: ['F', 'G', 'F', 'G', 'F'],
    arp: { from: 0, octave: 5, vol: 0.05, order: 'updown' },
    bass: [[R, 2, 3.5], null, null, null, [F, 2, 3.5], null, null, null],
    drums: [['k.......', '........', '....h...']],
  },
  // the rain dance: jungle drums and a bouncy pipe tune, D dorian
  'bg-rainforest': {
    name: 'Rain Dance', key: 'Ddor',
    bpm: 140,
    leadWave: 'triangle', leadVol: 0.5,
    lead: ['. . . . . . . .', 'D5 - F5 G5 A5 - G5 F5', 'E5 - G5 A5 B5 - A5 G5', 'A5 C6 A5 G5 F5 G5 E5 -', 'D5 - A5 - D6 - - -'],
    chords: ['Dm', 'Dm', 'Em', 'C', 'Dm'],
    arp: { from: 1, octave: 4, vol: 0.05 },
    bass: [[R, 2], null, [R, 2], [F, 1], null, [R, 2], null, [F, 1]],
    drums: [['t..t.tt.', 'k...k...', '........'], ['t.tt.tt.', 'k..k.k..', 'h.h.h.h.']],
    fill: ['t.t.t...', 'k...k...', 'h.h.o...'],
  },
  // the northern lights and the leaping orcas: the lighthouse's call from the concert piece,
  // answered by the bay, D major. The climb starts as the big orca leaps.
  'bg-fjord': {
    name: 'Lighthouse Call', key: 'D',
    bpm: 132, echo: 0.4,
    leadWave: 'pulse25', leadVol: 0.3,
    lead: ['E5 - F#5 - B5 - A5 -', 'E5 F#5 B5 A5 E5 F#5 B5 A5', 'D6 - C6 B5 G5 - - -', 'E5 F#5 B5 A5 C#6 - E6 -', 'D6 - A5 - D6 - - -'],
    chords: ['D', 'Bm', 'G', 'A', 'D'],
    arp: { from: 1, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.04 },
    bass: [[R, 2, 3.5], null, null, null, [F, 2, 3.5], null, null, null],
    drums: [['k.......', '........', '..h...h.'], ['k...k...', '....s...', 'h.h.h.h.']],
    fill: ['k...k...', '........', 'h.h.o...'],
    drumVol: 0.8,
  },
};

/**
 * Show tunes that are not in the songbook: they only play in their map's show.
 * Zion Canyon: thunder low down while the storm is on, then River Runner (maploops.js) at double
 * speed on a surf guitar, for skeletons on mountain bikes.
 * The Florida Keys: a tune on a nylon guitar over a son's clave, bar for bar with the scenes of oldman.js.
 */
const SURF = { harm: [1, 0.85, 0.7, 0.5, 0.42, 0.3, 0.2, 0.14, 0.1], env: 'pluck', ring: 0.6, attack: 0.003, soft: 10 };
const NYLON = { harm: [1, 0.55, 0.32, 0.16, 0.1, 0.05, 0.03], env: 'pluck', ring: 0.9, attack: 0.004, soft: 7 };
// a concertina (as in Buccaneer Bay's map song, maploops.js)
const CONCERTINA = {
  harm: [1, 0.25, 0.7, 0.18, 0.46, 0.12, 0.3, 0.08, 0.18, 0.05, 0.1], env: 'hold', attack: 0.022, twin: 9,
  body: [['lowpass', 3600, 0, 0.6], ['peaking', 1100, 4, 1.5]],
};
export const SHOW_TUNES = {
  // Buccaneer Bay's kraken with a toothache (krakenshow.js): 28 bars of 6/8, a bar a second, so every
  // change of picture is on a bar or its second beat; the cannon is the downbeat of bar 20
  'bg-pirate': {
    name: "The Kraken's Tooth", key: 'Am', meter: '6/8',
    bpm: 180, beat: 6, echo: 0.18, leadWave: CONCERTINA, leadVol: 0.5, drumVol: 0.78,
    lead: [
      'A5 - - - - -', 'A5 - - - - -', 'A5 - - G5 F5 E5', // 0.0 the bell rings, three times
      'A4 C5 E5 A5 E5 C5', 'A4 C5 F5 A5 F5 C5', 'A4 D5 F5 A5 F5 D5', // 3.0 the storm: the ship breaks loose
      'E5 B4 G#4 E3 - -', 'F3 - - G#3 - -', 'A3 - - B3 - C4', 'D4 - E4 F4 G#4 B4', // 6.5 (beat 2) the arms rise, slowly, then faster
      'C6 - - A5 - -', 'G5 - - E5 - G5', 'F5 - - - E5 D5', // 10.0 the huge eye, one tear: tender
      'E5 - - F4 E4 .', 'F4 E4 . F4 E4 .', 'A4 C#5 E5 A5 - -', // 13.5 (beat 2) the tooth throbs... and an idea!
      'C#6 - - E4 A4 E4', 'D4 F4 A4 D5 A4 F4', 'F4 A4 C5 F5 C5 A4', 'G#4 B4 E5 G#5 B5 D6', // 16.5 (beat 2) swinging to and fro, higher and higher, the knot pulls tight
      'A3 - - - - .', '. . . E5 F#5 G#5', // 20.0 BOOM on the downbeat; the tooth flies
      'A4 - - - A4 -', 'E5 - - - D5 -', 'C#5 - - - B4 -', 'D5 - - E5 F#5 G#5', // 22.0 sunrise: the shanty's call (Stomp the Deck), twice as broad and in A major
      'A4 - A4 E5 - D5', 'C#5 - B4 A4 . A5', // 25.5 (beat 2) the dance: the call at speed, its answer, and a wave
    ],
    chords: ['A5', 'A5', 'A5', 'Am', 'F', 'Dm', 'E', 'E', 'Am', 'E', 'F', 'C', 'Dm', 'E', 'E', 'A', 'A', 'Dm', 'F', 'E', 'A', 'A', 'A', 'A', 'F#m', 'E', 'A', 'A'],
    arp: { from: 22, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.035 },
    bass: [[R, 2, 1.8], null, null, [F, 2, 0.9], null, null], // rocks like a hull, all the way through
    drums: [
      ['t.....'], ['t.....'], ['t..t.t'],
      ['k..k..', 't.tt.t', 'hhhhhh'], ['k..k..', 't.tt.t', 'hhhhhh'], ['k.kk.k', 't.tt.t', 'hhhhhh'],
      ['k.....', 'hhh...'], ['t.....'], ['t..t..'], ['t.tt.t', '...s.s'],
      ['......'], ['......'], ['......'],
      ['...t..'], ['t..t..'], ['...o..'],
      ['...h.h'], ['k..h.h', '...t..'], ['k..k..', '..s..s', 'h.hh.h'], ['k.kk.k', 'ssssss', 'hhhhhh'],
      ['k.....', 't.....', 's.....', 'o.....'], ['...h.h'],
      ['k..t..', 'o.....'], ['k..t..', '...h..'], ['k..t..', '...h..'], ['k..k.k', '...sss', 'o.....'],
      ['k..k..', '..s..s', 'hhhhhh'], ['k..k.k', '..s...', 'hhho..'],
    ],
  },
  'bg-keys': {
    name: 'The Old Man and the Marlin', key: 'D',
    bpm: 144, echo: 0.2, leadWave: NYLON, leadVol: 0.62, drumVol: 0.8,
    lead: [
      'A4 - D5 E5 F#5 - E5 D5', 'B4 - D5 G5 F#5 - E5 -', // the skiff sets out: the theme
      'D3 - - F3 - - A3 -', 'Bb3 - - - C#4 - - -', // deep down
      'D5 A4 D5 F5 E5 C5 E5 G5', 'F5 D5 F5 Bb5 A5 E5 C#5 A4', // the tow
      'A3 . A3 . A5 - D6 E6', 'F#6 - - - - A5 D3 -', // hush... and it leaps on beat 3
      'G3 . Bb4 A4 G3 . D5 C#5', 'A3 . C#5 Bb4 A3 . E5 D5', 'G4 A4 Bb4 D5 C#5 E5 A5 .', // sharks
      'F5 - - E5 D5 - - -', 'Bb4 - - - A4 - - -', // home by moonlight
      'A4 - D5 E5 F#5 - - -', 'B4 - D5 G5 F#5 - E5 -', 'D5 - - - - - - -', // lions: the theme again, broad
    ],
    chords: ['D', 'G A', 'Dm', 'Bb A', 'Dm C', 'Bb A', 'A D', 'D', 'Gm', 'A', 'Gm A', 'Dm', 'Gm A', 'D', 'G A', 'D'],
    arp: { from: 13, wave: NYLON, octave: 4, vol: 0.07 },
    bass: [[R, 2], null, null, [F, 2], null, null, [R, 3], null], // the tresillo of a son
    drums: [
      ['t..t..t.', 'h.h.h.h.'], ['..t.t...', 'h.h.h.h.'],
      ['k.......'], ['k.....tt'],
      ['k..k..k.', '..s...s.', 'hhhhhhhh'], ['k..kk.k.', '..s.s.ss', 'hhhhhhhh'],
      ['....k...', '....s...', 'h.h.o...'], ['......kt', '......s.', '......o.'],
      ['t...t...', 'k...k...', '.hhh.hhh'], ['t...t...', 'k...k...', '.hhh.hhh'], ['k.k.k.k.', '.s.s.sss', 'hhhhhhhh'],
      ['k.....k.', 'h.hhh.h.'], ['k.....k.', 'h.hhh.h.'],
      ['t..t..t.', 'k...k...', 'h.h.h.h.'], ['..t.t...', 'k...k.ss', 'h.h.h.o.'], ['k.......', 'o.......'],
    ],
  },
  'bg-zion': {
    name: 'Bones on Bikes', key: 'G',
    bpm: 208, echo: 0.22, leadWave: SURF, leadVol: 0.6,
    lead: ['G3 - - - F3 - - -', 'G3 - - - Bb3 - - -', 'G3 - A3 - Bb3 - B3 -', 'D4 D4 E4 E4 F#4 F#4 A4 A4', 'E5 - G5 - C6 - A5 G5', 'B5 - G5 - D5 - - -', 'E5 - G5 - C6 - E6 -', 'D6 - - A5 D5 - E5 F#5',
      'F5 - A5 - C6 - A5 F5', 'G5 - E5 - C5 - E5 -', 'D5 - G5 - B5 - A5 -', 'G5 G5 . G5 G5 . D6 -', 'G5 - - - . . . .'],
    chords: ['G', 'G', 'G', 'D', 'C', 'G', 'C', 'D', 'F', 'C', 'G D', 'G', 'G'],
    bass: [[R, 2], [R, 2], [F, 2], [R, 2], [R, 3], [R, 2], [F, 2], [R, 2]],
    drums: [['k..kk...', '..s...s.', 'hhhhhhhh']],
    fill: ['k.k.k.k.', 's.ssssss', '........'],
  },
};
