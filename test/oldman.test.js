// The Florida Keys' show and its tune are written to the same clock (js/oldman.js, SHOW_TUNES in js/songs.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { OLD_MAN } from '../js/oldman.js';
import { SHOW_TUNES, barChords } from '../js/songs.js';

test('the tune is as long as the story, eight steps to every bar', () => {
  const tune = SHOW_TUNES['bg-keys'];
  tune.lead.forEach((bar, i) => assert.equal(bar.split(/\s+/).length, 8, `bar ${i + 1}`));
  assert.equal(tune.chords.length, tune.lead.length);
  assert.equal(tune.drums.length, tune.lead.length);
  tune.chords.forEach((c) => assert.ok(barChords(c).length));
  const ends = 0.2 + tune.lead.length * 8 * (60 / tune.bpm / 2);
  assert.ok(Math.abs(ends - OLD_MAN.dur) < 0.6, `${ends} s of music, ${OLD_MAN.dur} s of story`);
});

test('every sound and every shake is inside the show', () => {
  for (const [t, kind] of OLD_MAN.sfx) assert.ok(t >= 0 && t < OLD_MAN.dur && kind, `${kind} at ${t}`);
  for (const [a, b] of OLD_MAN.quake) assert.ok(a < b && b < OLD_MAN.dur);
});
