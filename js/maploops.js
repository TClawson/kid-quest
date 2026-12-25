// The long map loops: what the village plays on the maps that have one (music.js startMusic),
// in place of the 16-bar song in songs.js. songs.js keeps the 16-bar songs for everything
// else (the songbook, sheet music, the studio, the shows).
// Same tokens as songs.js (lead: one bar per string, one token per step, '-' holds, '.' rests;
// chords: one per bar; bass: [chord tone, octave, length in steps] or null per step), but a
// loop is a list of sections, played in order and then round again. Each section has its own
// bars and can set its own meter, voices and drums:
//   beat: steps a bar (the song's, else 8); barEighths: how long a bar lasts in the song's
//     eighths (a bar of 6 steps in the time of 8 sways in two); the step is barEighths / beat
//     of an eighth. One number for the section, or one for each bar (it speeds up or slows).
//   leadWave, leadVol, lead2Vol, bassVol, arp, bass, drums, fill: as in songs.js, for this
//     section (else the loop's own). arp.from and the drums count the section's bars; the fill
//     is the section's last bar.
//     A voice can be a wave's name or a voice's settings (as in studiokit.js VOICES,
//     and more: see styledVoice in music.js). In a tune, 'C4>C#4' slides into C sharp from C.
//   lead2: a second voice under the tune, a bar per lead bar (null: none in that bar), in the
//     tune's voice or its own (lead2Wave).
//   kit: the drums' sound (as in studiokit.js KITS), else the game's.
//   inv: per bar, the chord tone the bass takes where its pattern asks for the root (a tone,
//     or [tone, octave shift]).
//   comp: { steps, vol, lo, len, env, bars }: the chord, soft, on those steps of each bar (or
//     only in bars), voiced upwards from midi lo; strum: seconds from one string to the next.
//   flow: { pattern, wave, vol, env, len, off }: one accompaniment note per step ([chord tone,
//     octave] or null), except in the bars in off.
const R = 0, T = 1, F = 2;

const WALTZ_A = [
  'A4 - D5 - F5 -', 'F5 - D5 - Bb4 -', 'A4 - C5 - F5 -', 'E5 - - - . .',
  'D5 - F5 - A5 -', 'Bb5 - A5 - F5 -', 'G5 - Bb5 - D6 -', 'C#6 - - - A5 -',
  'C6 - A5 - F5 -', 'G5 - E5 - C5 -', 'D5 - F5 - A5 C6', 'Bb5 - - - F5 -',
  'G5 - A5 - Bb5 -', 'A5 - G5 - E5 -', 'D5 - - - . .',
];
const WALTZ_CHORDS = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Dm'];

// The fjord (from the concert piece "Alaskan Fjord/Northern Lights", its second take, in 4/4): the
// sixteen-bar tune as it is written there (bars 1 to 8, bars 9 to 11, the triplet bar, bars 13 to
// 16), with the snow that falls over it (a second voice; under bar 4, the thirds of its way down).
const FJORD_TUNE = [
  'F#5 - - C#6 D6 - A5 -', 'D5 - F#5 - B5 - - -', 'G5 - - G5 B5 - D6 -', 'C#6 - - B5 A5 F#5 E5 D5',
  'A4 - - A4 F#5 E5 D5 -', 'A5 - - - C#5 - C#5 -', 'B4 C5 D5 - C6 B5 G5 -', 'A5 - B5 - - - - -',
];
const FJORD_SNOW = [
  null, '. . . . . F#6 D6 A5', '. E6 B5 . . . . .', 'A5 - - G5 F#5 D5 C#5 B4',
  null, '. D6 E6 . . . . .', null, '. . . F#6 E6 A5 . F#5',
];
const FJORD_CHORDS = ['D', 'Bm', 'Em', 'A', 'F#m', 'A', 'C', 'Bm'];
const FJORD_END = ['G4 B4 D5 B5 A5 G5 E5 D5', 'E5 - G5 - B5 - - -', 'C6 B5 G5 - A5 G5 E5 -'];
const FJORD_END_SNOW = [null, '. . . . . E6 D6 A5', null];
// the triplet bar, in 24 steps (a triplet eighth is two of them, an eighth three): falling, as
// the tune has it, and rising, as the northern lights turn it
const FJORD_FALL = 'G5 - E5 - D5 - E5 - C#5 - B4 - C#5 - A4 - G4 - A4 - - E4 - -';
const FJORD_FALL_UNDER = 'B4 - - - - - A4 - - - - - E4 - - - - - C#4 - - . . .';
const FJORD_RISE = 'G4 - A4 - C#5 - B4 - C#5 - E5 - D5 - E5 - G5 - A5 - - - - -';
const FJORD_HOME = ['F#4 - - C#5 D5 - A4 -', 'D4 - F#4 - B4 - - -', 'B3 C4 D4 - C5 B4 G4 -', 'A4 - D4 - - - - -'];
const FJORD_HOME_SNOW = [null, '. . . . . D6 B5 A5', null, '. . . . D6 - - -'];
/** Bars an octave higher. */
const up = (bars) => bars.map((line) => line.replace(/\d/g, (d) => Number(d) + 1));
// The fjord's loop counts in eighths at 112 quarter notes a minute: a 4/4 bar at `bpm` quarters
// a minute lasts 896 / bpm of them.
const at = (bpm) => 896 / bpm;
const rep = (x, n) => Array(n).fill(x);
// a rolling left hand: the bass note, then the chord broken upwards and back
const ROLLING = { pattern: [null, [F, 2], [R, 3], [F, 2], [R, 3], [T, 3], [R, 3], [F, 2]], wave: 'triangle', vol: 0.2, env: 'pluck', len: 1.5 };
const HELD = [[R, 2, 7.5], ...rep(null, 7)];
const QUIET = [['........']];

// The Wild West's band: a plucked, twangy guitar, a low hum, and stomps and claps for drums.
const TWANG = { harm: [1, 0.75, 0.5, 0.36, 0.26, 0.18, 0.12, 0.08], env: 'pluck', ring: 0.7, attack: 0.004, twin: 5, soft: 9 };
// The hum is shaped like a person's "oh" (the body's bumps are a mouth's), with a little breath.
const HUM = {
  harm: [1, 0.72, 0.52, 0.4, 0.3, 0.24, 0.19, 0.15, 0.12, 0.1, 0.08, 0.07], env: 'hold', attack: 0.075, fade: 0.6,
  vibrato: { rate: 5, cents: 18, delay: 0.32 }, breath: 0.07,
  body: [['lowpass', 2700, 0, 0.6], ['peaking', 480, 10, 2.2], ['peaking', 820, 7, 2.6], ['peaking', 1500, -9, 1], ['peaking', 2450, 5, 3]],
};
const STOMP = { kick: [105, 38, 0.3], tom: [150, 62, 0.26], snare: { len: 0.13, hp: 1000, vol: 0.4 }, hat: { len: 0.05, hp: 7500, vol: 0.1 }, open: { len: 0.2, hp: 6500, vol: 0.1 } };
// Zion Canyon's: the same hum from across the canyon (slower to speak, darker, no vibrato), a
// fingerpicked steel-string guitar (one string a note), and brushes with a soft foot.
const PICKED = { harm: [1, 0.7, 0.46, 0.3, 0.2, 0.13, 0.09, 0.06], env: 'pluck', ring: 0.9, attack: 0.004, soft: 8 };
const BRUSH = { kick: [92, 46, 0.2], tom: [165, 85, 0.2], snare: { len: 0.07, hp: 2400, vol: 0.2 }, hat: { len: 0.035, hp: 8200, vol: 0.09 }, open: { len: 0.14, hp: 7000, vol: 0.08 } };
// a bass that rolls along like a river
const ROLL = [[R, 2, 5], null, null, null, null, null, [R, 2, 1.6], null, [F, 2, 3.5], null, null, null, [R, 2, 1.8], null, [F, 2, 1.6], null];
const WEST_RIFF_E = 'E2 - - - G2>G#2 - B2 - D3 - - - B2 - - -';

// A concertina: two reeds a few cents apart (the twin), odd overtones strong, quick to speak.
const CONCERTINA = {
  harm: [1, 0.25, 0.7, 0.18, 0.46, 0.12, 0.3, 0.08, 0.18, 0.05, 0.1], env: 'hold', attack: 0.022, twin: 9,
  body: [['lowpass', 3600, 0, 0.6], ['peaking', 1100, 4, 1.5]],
};
// The crew humming: several men at once (a twin), a darker "oh" than HUM's.
const CHOIR = {
  harm: [1, 0.72, 0.52, 0.4, 0.3, 0.24, 0.19, 0.15, 0.12, 0.1, 0.08, 0.07], env: 'hold', attack: 0.07, fade: 0.7, twin: 11,
  vibrato: { rate: 4.6, cents: 14, delay: 0.3 }, breath: 0.05,
  body: [['lowpass', 2300, 0, 0.6], ['peaking', 430, 10, 2.2], ['peaking', 760, 7, 2.6], ['peaking', 1500, -8, 1], ['peaking', 2400, 4, 3]],
};

export const LOOPS = {
  'bg-ocean': {
    name: 'Bubble Waltz', bpm: 100, beat: 6,
    leadWave: 'triangle', leadVol: 0.55, echo: 0.35, drumVol: 0.6,
    sections: [
      { // the waltz as the kids know it, now with a soft chord on beats two and three
        name: 'The waltz',
        lead: [...WALTZ_A, 'A5 - F#5 - C5 -'],
        chords: [...WALTZ_CHORDS, 'D'],
        arp: { from: 4, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.04 },
        bass: [[R, 2, 2.5], null, null, null, [F, 2], null],
        comp: { steps: [2, 4], vol: 0.15, lo: 53, len: 1.7 },
        drums: [['k.....', '......', '..h.h.']],
      },
      { // the siren's lullaby from the grotto, an octave up, second voice underneath
        name: 'The lullaby',
        lead: [
          'D5 - - - D5 Eb5', 'D5 - G5 - - -', 'Bb5 - A5 - G5 -', 'F5 - - - F5 -',
          'Ab5 - G5 - F5 -', 'Eb5 - - - Eb5 -', 'D5 - - - C#5 -', 'G5 - - - - -',
          'G5 - - - G5 Ab5', 'G5 - D6 - - -', 'Eb6 - D6 - C6 -', 'Bb5 - - - F5 -',
          'Ab5 - G5 - F5 -', 'Eb5 - - - D5 Eb5', 'D5 - - - D5 -', 'G5 - - - Eb5 -',
          'C#5 - - - - -',
        ],
        lead2: [
          'Bb4 - - - - -', 'Bb4 - - - - -', 'D5 - C5 - Bb4 -', 'C5 - - - C5 -',
          'C5 - Bb4 - Ab4 -', 'Bb4 - - - Bb4 -', 'A4 - - - A4 -', 'D5 - Eb5 - D5 -',
          'Eb5 - - - - -', 'Bb4 - Bb5 - - -', 'G5 - F5 - Eb5 -', 'Eb5 - D5 - - -',
          'C5 - Bb4 - Ab4 -', 'C5 - - - - -', 'Bb4 - - - Bb4 -', 'Bb4 - - - Bb4 -',
          'A4 - - - - -',
        ],
        chords: ['Gm', 'Gm', 'Gm', 'F', 'Fm', 'Eb', 'D', 'Gm', 'Cm', 'Gm', 'Cm', 'Gm', 'Fm', 'Cm', 'Gm', 'Eb', 'A'],
        inv: [R, R, R, T, T, T, T, R, F, R, R, R, R, R, [F, -1], R, R],
        leadVol: 0.46, lead2Vol: 0.4, bassVol: 0.36,
        arp: null,
        bass: [[R, 2, 5.6], null, null, null, null, null],
        comp: { steps: [2, 4], vol: 0.07, lo: 55, len: 1.9, env: 'hold' },
        drums: [['......']],
      },
      { // the waltz again, fuller: thirds under the tune, passing notes and the falling bubbles
        name: 'The full current',
        lead: [
          'A4 - D5 E5 F5 -', 'F5 - D5 - Bb4 -', 'A4 - C5 E5 F5 -', 'E5 - - - . .',
          'D5 - F5 G5 A5 -', 'Bb5 - A5 G5 F5 -', 'G5 - Bb5 - D6 -', 'C#6 - - - A5 -',
          'C6 C5 A5 A4 F5 F4', 'G5 G4 E5 E4 C5 C4', 'D5 D4 F5 F4 A5 C6', 'Bb5 - A5 G5 F5 -',
          'G5 - A5 - Bb5 -', 'A5 - G5 F5 E5 -', 'D5 - - - . .', 'E5 - C#5 - E5 -',
        ],
        lead2: [
          'F4 - F4 - A4 -', 'D5 - Bb4 - F4 -', 'F4 - F4 - A4 -', 'C5 - - - . .',
          'A4 - D5 - F5 -', 'F5 - - - D5 -', 'D5 - G5 - Bb5 -', 'A5 - - - E5 -',
          null, null, null, 'F5 - - - D5 -',
          'D5 - D5 - G5 -', 'E5 - C#5 - C#5 -', 'A4 - - - . .', 'C#5 - A4 - C#5 -',
        ],
        chords: [...WALTZ_CHORDS, 'A'],
        lead2Vol: 0.4,
        arp: { from: 0, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.04 },
        bass: [[R, 2, 2.5], null, null, null, [F, 2], null],
        comp: { steps: [2, 4], vol: 0.15, lo: 53, len: 1.7 },
        drums: [['k.....', '......', '..h.h.']],
        fill: ['k.....', '......', '..h.o.'],
      },
    ],
  },

  'bg-meadow': {
    name: 'Forest Village', bpm: 132, beat: 8,
    sections: [
      { // the village tune exactly as it is in the game
        name: 'Forest Village',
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
        fill: ['k...k...', '........', 'h.h.....'],
      },
      { // the path into the woods (from the concert piece): the tune's hop winds down over a bass
        // that walks from C to the Oak's D, and the drums thin out
        name: 'The path',
        leadVol: 0.24, lead2Vol: 0.6,
        lead: ['E5 - . E5 G5 E5 C5 -', 'D5 - . D5 G5 D5 B4 -', 'C5 - . C5 E5 - A4 -', 'B4 - - - D5 - B4 -'],
        lead2: ['C5 - . C5 E5 C5 G4 -', 'B4 - . B4 D5 B4 G4 -', 'A4 - . A4 C5 - E4 -', 'G4 - - - B4 - G4 -'],
        chords: ['C', 'G', 'Am', 'G'],
        inv: [[R, 1], T, R, R],
        arp: null, bassVol: 0.45,
        bass: [[R, 2, 3.7], null, null, null, [R, 2, 3.7], null, null, null],
        comp: { steps: [2, 6], vol: 0.07, lo: 55, len: 1.8, env: 'hold' },
        drums: [['k.......', '........', 'h.h.h.h.'], ['........', '........', 'h...h...']],
      },
      { // the shadow on the path (F to F minor), already in the Oak's soft voice
        name: 'The shadow',
        leadWave: 'triangle', leadVol: 0.5, lead2Vol: 0.4, bassVol: 0.4,
        lead: ['A4 - - - Ab4 - - -'],
        lead2: ['F4 - - - F4 - - -'],
        chords: ['F Fm'],
        arp: null,
        bass: [[R, 2, 7.6], null, null, null, null, null, null, null],
        comp: { steps: [2, 6], vol: 0.07, lo: 55, len: 1.8, env: 'hold' },
        drums: [['........']],
      },
      { // one bar that already sways in two, so the Oak's rocking starts before its tune
        name: 'The sway begins',
        beat: 6, barEighths: 8,
        leadWave: 'triangle', leadVol: 0.5, lead2Vol: 0.4, bassVol: 0.36,
        lead: ['G4 - - - - -'],
        lead2: ['E4 - - - - -'],
        chords: ['Em'],
        arp: null,
        bass: [[R, 2, 5.5], null, null, null, null, null],
        flow: { pattern: [null, [F, 2], [T, 3], [F, 3], [T, 3], [F, 2]], wave: 'triangle', vol: 0.24, env: 'pluck', len: 1.6 },
        drums: [['......']],
      },
      { // the Great Oak's tune: same bar length, but each bar sways in two (6/8)
        name: 'The Great Oak',
        beat: 6, barEighths: 8,
        leadWave: 'triangle', leadVol: 0.5, lead2Vol: 0.4, bassVol: 0.36,
        lead: [
          'F4 - A4 D5 - C5', 'B4 - - A4 - G4', 'F4 - A4 C5 - F4', 'G4 - - - - -',
          'F4 - A4 D5 - C5', 'B4 - - A4 - G4', 'G4 - A4 C5 - A4', 'D5 - - - - -',
          'A4 - C5 F5 - E5', 'D5 - - C5 - B4', 'B4 - D5 G5 - F5', 'E5 - - D5 - C5',
          'F4 - A4 D5 - C5', 'B4 - - A4 - G4', 'G4 - A4 C5 - A4', 'D5 - - - - -',
        ],
        lead2: [
          null, null, null, 'E4 - - - - -',
          'D4 - F4 F4 - E4', 'G4 - - F4 - E4', 'E4 - F4 E4 - F4', 'A4 - - - - -',
          'F4 - A4 A4 - G4', 'G4 - - E4 - D4', 'D4 - G4 B4 - A4', 'G4 - - F4 - E4',
          'D4 - F4 F4 - E4', 'G4 - - F4 - E4', 'E4 - F4 E4 - F4', 'F#4 - - A4 - -',
        ],
        chords: ['Dm', 'G', 'F', 'C', 'Dm', 'G', 'C', 'Dm', 'F', 'C', 'G', 'C', 'Dm', 'G', 'C', 'D'],
        inv: [R, R, R, R, R, R, R, R, R, T, R, R, R, R, R, R],
        arp: null,
        bass: [[R, 2, 5.5], null, null, null, null, null],
        flow: { pattern: [null, [F, 2], [T, 3], [F, 3], [T, 3], [F, 2]], wave: 'triangle', vol: 0.24, env: 'pluck', len: 1.6, off: [4, 5, 6, 7] },
        comp: { steps: [3], vol: 0.09, lo: 55, len: 2.6, env: 'hold', bars: [4, 5, 6, 7] },
        drums: [['......', '......', '......'], ['......', '......', 'h..h..']],
      },
      { // waking up: back in the village's beat, the tune's hop climbs from the Oak's register
        name: 'Waking up',
        leadVol: 0.2, lead2Vol: 0.6, bassVol: 0.45,
        lead: ['G4 - B4 - D5 - B4 D5', 'A4 - C5 - E5 - C5 E5'],
        lead2: ['D4 - G4 - B4 - G4 B4', 'E4 - A4 - C5 - A4 C5'],
        chords: ['G', 'Am'],
        arp: null,
        bass: [[R, 2, 3.7], null, null, null, [F, 2, 3.7], null, null, null],
        comp: { steps: [2, 6], vol: 0.07, lo: 55, len: 1.8, env: 'hold' },
        drums: [['........', '........', 'h...h...'], ['k.......', '........', 'h.h.h.h.']],
      },
      { // the climb and the tune's own pickup, drums and sparkle coming back
        name: 'The lift',
        leadVol: 0.27,
        lead: ['A4 C5 F5 C5 A4 C5 F5 A5', 'G5 - - - D5 E5 F5 D5'],
        chords: ['F', 'G'],
        arp: { from: 0, vol: 0.05 },
        bass: [[R, 2], null, [R, 3], null, [F, 2], null, [R, 3], [F, 2]],
        drums: [['k...k...', '........', 'hhhhhhhh']],
        fill: ['k...k...', '..s.s.ss', 'hhhh....', '......tt'],
      },
      { // the village tune again as the Dance of the Lights: the longer climb and the broad ending
        name: 'Dance of the Lights',
        lead: [
          'E5 - G5 - C6 - B5 A5', 'G5 - E5 C5 A4 - C5 E5', 'F5 - A5 - C6 - A5 F5', 'G5 - - - D5 E5 F5 D5',
          'E5 - G5 - C6 - D6 E6', 'D6 - B5 - G5 - E5 G5', 'A5 G5 F5 A5 C6 - A5 -', 'B5 - D6 - G5 - . .',
          'A5 - . A5 C6 A5 F5 -', 'B5 - . B5 D6 B5 G5 -', 'G5 - B5 - E6 - D6 B5', 'C6 - - - A5 - E5 -',
          'F5 A5 C6 A5 F5 A5 C6 F6', 'G5 B5 D6 B5 G5 B5 D6 G6', 'A5 C6 E6 C6 A5 C6 E6 A6', 'C6 A5 F5 A5 C6 F6 A6 F6',
          'E6 - D6 - C6 - G5 -', 'F5 - G5 - B5 - D6 -', 'E6 - D6 - C6 - G5 -', 'C6 - - - . . . .',
        ],
        lead2: [
          null, null, null, null,
          'E4 - G4 - C5 - D5 E5', 'D5 - B4 - G4 - E4 G4', 'A4 G4 F4 A4 C5 - A4 -', 'B4 - D5 - G4 - . .',
          null, null, null, null,
          null, null, null, null,
          'C6 - B5 - G5 - E5 -', 'D5 - F5 - G5 - B5 -', 'C6 - B5 - G5 - E5 -', 'E5 - - - . . . .',
        ],
        chords: ['C', 'Am', 'F', 'G', 'C', 'Em', 'F', 'G', 'Dm', 'G', 'Em', 'Am', 'F', 'G', 'Am', 'F', 'C', 'G', 'C', 'C'],
        inv: [R, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R, F, R, R, R],
        lead2Vol: 0.45,
        arp: { from: 0 },
        bass: [[R, 2], null, [R, 3], null, [F, 2], null, [R, 3], [F, 2]],
        drums: [['k...k...', '..s...s.', 'hhhhhhhh'], ['k...k...', '..s...s.', 'hhhhhhhh', '.......t'], ['k..kk...', '..s...s.', 'hhhhhhho'], ['k..kk...', '..s...s.', 'hhhhhhho'], ['k...k...', '..s...s.', 'hhhhhhho', '......tt']],
        fill: ['k...k...', '..s.s.ss', 'h.h.....'],
      },
    ],
  },
  // A day on the fjord, in the concert piece's order: setting out, the open ocean, a dark cloud
  // (the storm's first bars; the storm itself stays in the concert piece), the cove's call, the
  // northern lights and the lighthouse. The lighthouse ends where the tune begins, so the loop
  // goes round from the tune's second half into its first.
  'bg-fjord': {
    name: 'Alaskan Fjord', bpm: 112, beat: 8, echo: 0.3, drumVol: 0.6, gain: 0.93,
    sections: [
      { // the tune, high and plain over a bass note and soft chords, the first flakes above it
        name: 'Setting out',
        leadWave: 'triangle', leadVol: 0.5, lead2Vol: 0.5, bassVol: 0.4,
        lead: FJORD_TUNE.slice(0, 4),
        lead2: FJORD_SNOW.slice(0, 4),
        chords: FJORD_CHORDS.slice(0, 4),
        arp: null,
        bass: [[R, 2, 1.9], ...rep(null, 7)],
        comp: { steps: [2, 4, 6], vol: 0.1, lo: 54, len: 1.7 },
        drums: QUIET,
      },
      { // its second phrase, a little louder, over the rolling left hand
        name: 'Under sail',
        leadWave: 'triangle', leadVol: 0.5, lead2Vol: 0.45, bassVol: 0.32,
        lead: FJORD_TUNE.slice(4),
        lead2: FJORD_SNOW.slice(4),
        chords: FJORD_CHORDS.slice(4),
        arp: null,
        bass: HELD,
        flow: ROLLING,
        drums: [['k.......', '........', '..h...h.']],
      },
      { // the open ocean: the motif (two bars to a line here, so its long notes can cross the bar line) over its three-note figure
        name: 'The open ocean',
        beat: 16, barEighths: 2 * at(104),
        leadWave: 'triangle', leadVol: 0.5, lead2Vol: 0.6, bassVol: 0.3,
        lead: [
          'A4 - - D5 - - F#5 - - - G5 - - - D5 A4', 'B4 - - E5 - - G5 - - - A5 - - - E5 B4',
          'E4 - - A4 - - C5 - - - D5 - - - A4 E4', 'F#5 - - B5 - - D6 - - - . . . . . .',
        ],
        lead2: [
          'C#4 D4 A3 . . . . . C#4 D4 A3 . . . . .', 'D4 E4 B3 . . . . . D4 E4 B3 . . . . .',
          'C4 D4 G3 . . . . . C4 D4 G3 . . . . .', 'C4 D4 A3 C4 D4 A3 D4 A3 C4 D4 A3 C4 D4 A3 F#3 D3',
        ],
        chords: ['F#m', 'G', 'C', 'D'],
        arp: null,
        bass: [...HELD, ...HELD],
        drums: [['................']],
      },
      { // a dark cloud: the motif turns minor and hurries (the storm's first four bars)
        name: 'A dark cloud',
        beat: 16, barEighths: [2 * at(114), 2 * at(121)],
        leadWave: 'triangle', leadVol: 0.45, lead2Vol: 0.48, bassVol: 0.34,
        lead: ['A4 - - D5 - - F5 - - - G5 - - - D5 A4', 'D5 - - G5 - - Bb5 - - - C6 - - - G5 D5'],
        lead2: ['. F3 A3 C4 D4 A3 D4 A3 . F3 A3 C4 D4 A3 D4 A3', '. G3 Bb3 D4 E4 Bb3 E4 Bb3 . G3 Bb3 D4 E4 G3 E4 G3'],
        chords: ['Dm', 'Gm'],
        inv: [T, R],
        arp: null,
        bass: [...HELD, ...HELD],
        drums: [['k.......k.......', '................', '................']],
      },
      { // the cove: the cloud's running pattern goes on under the call, turned major, and eases; then the dominant, ready for the lights
        name: 'The cove',
        barEighths: [at(112), at(104)],
        leadWave: 'triangle', leadVol: 0.45, lead2Vol: 0.44, bassVol: 0.3,
        lead: ['B5 - A5 G5 D5 - E5 -', 'E5 - - - - - - -'],
        lead2: ['. G3 B3 D4 E4 B3 E4 B3', '. A3 C#4 E4 G4 E4 C#4 A3'],
        chords: ['G', 'A'],
        arp: null,
        bass: HELD,
        drums: QUIET,
      },
      { // the northern lights: the tune bright, a second voice under it, sparks, a striding left hand
        name: 'The northern lights',
        barEighths: at(120),
        leadWave: 'pulse25', leadVol: 0.36, lead2Vol: 0.5, bassVol: 0.56,
        lead: [...FJORD_TUNE.slice(0, 4), 'A4 - - A4 D5 E5 F#5 -', ...FJORD_TUNE.slice(5)],
        lead2: [
          'D5 - - - F#5 - F#5 -', 'B4 - D5 - F#5 - - -', 'E5 - - - G5 - B5 -', 'A5 - - G5 F#5 D5 C#5 B4',
          'F#4 - - - A4 - A4 -', 'E5 - - - A4 - A4 -', '. . G4 - E5 - E5 -', 'D5 - F#5 - - - - -',
        ],
        chords: FJORD_CHORDS,
        arp: { from: 0, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.04 },
        bass: [[R, 2, 1.8], null, null, null, [F, 2, 1.8], null, null, null],
        comp: { steps: [2, 6], vol: 0.15, lo: 54, len: 1.7 },
        drums: [['k.......', '........', '..h...h.'], ['k...k...', '........', '..h.h.h.']],
      },
      { // its quiet middle
        name: 'The lights, quieter',
        barEighths: at(120),
        leadWave: 'pulse25', leadVol: 0.28, lead2Vol: 0.5, bassVol: 0.45,
        lead: FJORD_END,
        lead2: FJORD_END_SNOW,
        chords: ['G', 'Em', 'C'],
        arp: { from: 0, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.03 },
        bass: [[R, 2, 3.6], null, null, null, [F, 2, 3.6], null, null, null],
        comp: { steps: [4], vol: 0.12, lo: 54, len: 3.4 },
        drums: [['........', '........', '..h...h.']],
      },
      { // the triplet bar climbs here, and slows
        name: 'The lights climb',
        beat: 24, barEighths: at(104),
        leadWave: 'pulse25', leadVol: 0.33, bassVol: 0.48,
        lead: [FJORD_RISE],
        chords: ['A'],
        arp: null,
        bass: [[R, 2, 22], ...rep(null, 23)],
        comp: { steps: [0], vol: 0.12, lo: 54, len: 20, env: 'hold' },
        drums: [['........................']],
      },
      { // the tune comes home at full strength, an octave lower, and ends on a high D
        name: 'The lights, full',
        barEighths: at(120),
        leadWave: 'pulse25', leadVol: 0.4, lead2Vol: 0.5, bassVol: 0.58,
        lead: ['F#4 - - C#5 D5 - A4 -', 'D4 - F#4 - B4 - - -', 'B4 C5 D5 - A5 B5 C6 -', 'D6 - - - - - - -'],
        lead2: ['D4 - - - A4 - F#4 -', 'B3 - D4 - F#4 - - -', 'G4 A4 B4 - F#5 - E5 -', 'A5 - - - - - - -'],
        chords: ['D', 'Bm', 'C', 'D'],
        arp: { from: 0, wave: 'pulse12', octave: 5, order: 'updown', vol: 0.04 },
        bass: [[R, 2, 1.8], null, null, null, [F, 2, 1.8], null, null, null],
        comp: { steps: [2, 6], vol: 0.15, lo: 54, len: 1.7 },
        drums: [['k...k...', '........', '..h.h.h.']],
        fill: ['k.......', '........', '..h.o...'],
      },
      { // the lighthouse: the tune's second half, soft, a bass note and a held chord
        name: 'The lighthouse',
        barEighths: at(104),
        leadWave: 'triangle', leadVol: 0.42, lead2Vol: 0.45, bassVol: 0.3,
        lead: FJORD_END,
        lead2: FJORD_END_SNOW,
        chords: ['G', 'Em', 'C'],
        arp: null,
        bass: [[R, 2, 3.8], ...rep(null, 7)],
        comp: { steps: [4], vol: 0.09, lo: 54, len: 3.6, env: 'hold' },
        drums: QUIET,
      },
      { // the triplet bar falls, and slows
        name: 'The light turns',
        beat: 24, barEighths: at(90),
        leadWave: 'triangle', leadVol: 0.42, lead2Vol: 0.5, bassVol: 0.3,
        lead: [FJORD_FALL],
        lead2: [FJORD_FALL_UNDER],
        chords: ['A'],
        arp: null,
        bass: [[R, 2, 11], ...rep(null, 23)],
        comp: { steps: [12], vol: 0.09, lo: 54, len: 10, env: 'hold' },
        drums: [['........................']],
      },
      { // home: the tune low and very soft over the rolling left hand, a last flake, the chord left to ring
        name: 'Home',
        barEighths: at(104),
        leadWave: 'triangle', leadVol: 0.38, lead2Vol: 0.5, bassVol: 0.3,
        lead: FJORD_HOME,
        lead2: FJORD_HOME_SNOW,
        chords: ['D', 'Bm', 'C', 'D'],
        arp: null,
        bass: HELD,
        flow: { ...ROLLING, vol: 0.14, off: [3] },
        comp: { steps: [4], vol: 0.1, lo: 54, len: 4, env: 'hold', bars: [3] },
        drums: QUIET,
      },
    ],
  },
  // Buccaneer Bay: a stomping shanty in 6/8, A minor. The concertina calls, the crew hums the answer;
  // then all hands, and quick calls that climb round to the start. 38 seconds round.
  'bg-pirate': {
    name: 'Stomp the Deck', bpm: 150, beat: 6, gain: 1.06, kit: STOMP, drumVol: 0.7, echo: 0.12,
    leadWave: CONCERTINA, leadVol: 0.42, lead2Wave: CHOIR, lead2Vol: 0.8, bassVol: 0.4,
    bass: [[R, 2, 2.4], null, null, [F, 2, 1.8], null, null],
    comp: { steps: [2, 5], wave: CONCERTINA, vol: 0.07, lo: 57, len: 0.8 },
    sections: [
      { // the concertina calls, the crew answers
        name: 'The call',
        lead: ['A4 - A4 E5 - D5', 'C5 - B4 D5 - -', '. . . . . .', '. . . . . .', 'A4 - A4 E5 - G5', 'A5 - F5 D5 - -', '. . . . . .', '. . . . . .'],
        lead2: [null, null, 'A3 - C4 F4 - E4', 'E4 - C4 A3 - -', null, null, 'B3 - D4 E4 - D4', 'C4 - B3 A3 - -'],
        chords: ['Am', 'G', 'F', 'Am', 'Am', 'Dm', 'E', 'Am'],
        comp: null, lead2Vol: 1,
        drums: [['k.....', '...s..']],
      },
      { // the verse (the crew holds long notes), then the chorus (the crew sings along underneath)
        name: 'All hands',
        lead: [
          'E5 - E5 C5 - A4', 'C5 - D5 E5 - -', 'G5 - G5 E5 - C5', 'D5 - - B4 - G4',
          'E5 - E5 C5 - A4', 'C5 - D5 F5 - E5', 'D5 - B4 G#4 - B4', 'E5 - - D5 C5 B4',
          'A4 - A4 E5 - D5', 'C5 - B4 D5 - -', 'A4 - A4 F5 - E5', 'D5 - C5 E5 - -',
          'F5 - F5 A5 - G5', 'E5 - D5 C5 - A4', 'B4 - D5 E5 - D5', 'C5 - B4 A4 - -',
        ],
        lead2: [
          'A3 - - - - -', 'C4 - - - - -', 'E4 - - - - -', 'D4 - - - - -',
          'C4 - - - - -', 'C4 - - - - -', 'B3 - - - - -', 'B3 - - D4 - -',
          'E4 - E4 C4 - B3', 'E4 - D4 B3 - -', 'C4 - C4 A3 - C4', 'G3 - G3 C4 - -',
          'D4 - D4 F4 - E4', 'C4 - B3 A3 - A3', 'G#3 - B3 B3 - G#3', 'E4 - D4 C4 - -',
        ],
        chords: ['Am', 'Am', 'C', 'G', 'Am', 'F', 'E', 'E', 'Am', 'G', 'F', 'C', 'Dm', 'Am', 'E', 'Am'],
        drums: [['k.....', '...s..', '..h..h'], ['k..k..', '...s..', 'h.hh.h']],
      },
      { // heave and ho: a bar's call, a bar's echo, then up to the E chord and round again
        name: 'Heave and ho',
        lead: ['E5 - A5 G5 - E5', '. . . . . .', 'D5 - F5 E5 - C5', '. . . . . .', 'C5 - F5 A5 - F5', 'B4 - D5 G5 - D5', 'E5 - - D5 - B4', 'G#4 - B4 E5 - .'],
        lead2: [null, 'E4 - A4 G4 - E4', null, 'D4 - F4 E4 - C4', 'A3 - - C4 - -', 'B3 - - D4 - -', 'G#3 - - - - -', 'B3 - - E4 - .'],
        chords: ['Am', 'Am', 'Dm', 'Dm', 'F', 'G', 'E', 'E'],
        drums: [['k..k..', '...s..', '..h..h']],
        fill: ['k..k.k', '...sss', '......'],
      },
    ],
  },
  // Zion Canyon: an easy river groove. A picked guitar has the tune, a hum is the canyon answering
  // it. G with an F chord in it, in sixteenths, 30 seconds round (Taylor picked it of three).
  'bg-zion': {
    name: 'River Runner', bpm: 112, beat: 16, echo: 0.15, gain: 1.2, kit: BRUSH, drumVol: 0.8,
    leadWave: PICKED, leadVol: 0.6, lead2Wave: HUM, lead2Vol: 0.42, bassVol: 0.42,
    bass: ROLL,
    comp: { steps: [4, 12], wave: PICKED, vol: 0.15, lo: 55, len: 1.5, strum: 0.012 },
    sections: [
      { // the guitar calls, the hum answers
        name: 'Put in',
        barEighths: 8,
        lead: ['D4 - - - G4 - - - A4 - - - G4 - E4 -', '. . . . . . . . . . . . . . . .', 'Bb3>B3 - - - D4 - - - G4 - - - A4 - - -', '. . . . . . . . . . . . . . . .'],
        lead2: [null, 'D4 - - - G4 - - - A4 - - - G4 - E4 -', null, 'B3 - - - D4 - - - G4 - - - A4 - - -'],
        chords: ['G', 'C', 'G', 'Em'],
        inv: [R, [R, 1], R, R],
        drums: [['k.....k...k.....', '....s.......s...']],
      },
      { // the tune, the hum holding long notes under its second half
        name: 'Downriver',
        barEighths: 8,
        lead: [
          'E4 - - - G4 - - - C5 - - - A4 - G4 -', 'B4 - - - G4 - - - D4 - - - - - - -',
          'E4 - - - G4 - - - C5 - - - E5 - - -', 'D5 - - - - - - - A4 - - - D4 - - -',
          'F4 - - - A4 - - - C5 - - - A4 - F4 -', 'G4 - - - E4 - - - C4 - - - E4 - - -',
          'D4 - - - G4 - - - Bb4>B4 - - - A4 - - -', 'G4 - - - - - - - - - - - . . . .',
        ],
        lead2: [null, null, null, null, 'C4 - - - - - - - - - - - - - - -', 'C4 - - - - - - - - - - - - - - -', 'B3 - - - - - - - A3 - - - - - - -', 'B3 - - - - - - - - - - - . . . .'],
        lead2Vol: 0.3,
        chords: ['C', 'G', 'C', 'D', 'F', 'C', 'G D', 'G'],
        inv: [[R, 1], R, [R, 1], [R, 1], R, [R, 1], R, R],
        drums: [['k.....k...k.....', '....s.......s...', 'h.h.h.h.h.h.h.h.']],
      },
      { // the canyon hums the last line back, and the guitar walks up to the start
        name: 'The echo',
        barEighths: 8,
        lead: ['. . . . . . . . . . . . . . . .', '. . . . . . . . D4 - E4 - F#4 - A4 -'],
        lead2: ['D4 - - - G4 - - - B4 - - - A4 - - -', 'F#4 - - - - - - - - - - - . . . .'],
        chords: ['G', 'D'],
        inv: [R, [R, 1]],
        drums: [['k.....k...k.....', '....s.......s...'], ['k.....k...k.....', '....s.......s.s.']],
      },
    ],
  },
  // The Wild West: a slow stomp in A, on Taylor's eight chords, over a low bent riff, with two bars
  // of call and echo that pull back to the start. The map's own short loop (16 steps a bar); its
  // songbook piece is still being written.
  'bg-west': {
    name: 'The Sheriff', bpm: 74, beat: 16, echo: 0.28, gain: 1.25,
    kit: STOMP, drumVol: 0.78, bassVol: 0.42,
    leadWave: HUM, leadVol: 0.36, lead2Wave: TWANG, lead2Vol: 0.95,
    bass: [[R, 2, 3], ...rep(null, 7), [R, 2, 1.8], null, [R, 2, 3], ...rep(null, 5)],
    sections: [
      { // the tune, low, with the riff under it
        name: 'Alone',
        barEighths: 8,
        lead2Vol: 0.7,
        lead: [
          'E4 - - - - - D4 - C4 - - - A3 - - -', 'C4 - - - A3 - C4 - F4 - - - - - - -',
          'E4 - - - - - D4 - B3 - - - G3 - - -', 'G3>G#3 - - - - - - - B3 - - - - - - .',
        ],
        lead2: [
          'A2 - - - C3 - E3 - G3 - - - E3 - - -', 'F2 - - - C3 - - - F3 - - - C3 - A2 -',
          'E2 - - - G2 - B2 - D3 - - - B2 - - -', WEST_RIFF_E,
        ],
        chords: ['A5', 'F', 'Em', 'E'],
        drums: [['k.......k.k.....', '....s.......s...']],
      },
      { // the tune taller, the guitar strumming on the claps
        name: 'Standing tall',
        barEighths: 8,
        lead: [
          'D4>E4 - - - - - G4 - G4>A4 - - - C5 - - -', 'B4 - - - A4 - G4 - E4 - - - - - - -',
          'G4>G#4 - - - - - B4 - D5 - - - B4 - G#4 -', 'A4 - - - - - - - - - - - . . . .',
        ],
        lead2: [
          'A2 - - - - - E3 - A3 - - - E3 - - -', 'E2 - - - - - B2 - E3 - - - B2 - - -',
          WEST_RIFF_E, 'A2 - - - C3>C#3 - E3 - G3 - - - E3 - - -',
        ],
        chords: ['Am', 'Em', 'E', 'A5'],
        comp: { steps: [4, 12], wave: TWANG, vol: 0.1, lo: 52, len: 3, strum: 0.016 },
        drums: [['k.......k.k.....', '....s.......s...', 'h.h.h.h.h.h.h.h.']],
      },
      { // the riff calls, the tune echoes, the guitar walks up to the start
        name: 'The street',
        barEighths: 8,
        lead: ['. . . . . . . . . . . . . . . .', 'A4 - G4 - E4 - C4>C#4 - B3 - - - D4 - - -'],
        lead2: ['A2 - - - C3>C#3 - E3 - G3 - E3 - C3>C#3 - A2 -', 'A2 - - - - - - - E2 - G2 - G#2 - - -'],
        chords: ['A5', 'A5 E'],
        drums: [['k.......k.k.....', '....s.......s...'], ['k.......k.k.....', '....s.......s.ss']],
      },
    ],
  },
};
