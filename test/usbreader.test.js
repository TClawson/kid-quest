// The USB token reader's lines (js/stationrules.js tokenLine and readTokenText): what the
// Raspberry Pi Pico prints, turned into readings the station takes like a phone's NFC readings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenLine, tokenTextState, readTokenText, freshTap } from '../js/stationrules.js';

const feed = (chunks) => {
  const st = tokenTextState();
  const reads = [];
  for (const c of chunks) reads.push(...readTokenText(st, c));
  return { st, reads };
};

test('the reader\'s own session, line by line: a token arrives, rests, and leaves', () => {
  const { st, reads } = feed([
    'Buddy station token reader test\n',
    'Reader found on the I2C0 socket - chip version 0x15\n',
    'Hold a token on the reader.\n',
    'TOKEN 04:4f:23:9b:e4:2a:81\n',
    '  still here: 9 of 9 reads\n',
    '  still here: 10 of 10 reads\n',
    'GONE\n',
  ]);
  assert.deepEqual(reads, ['04:4f:23:9b:e4:2a:81', '04:4f:23:9b:e4:2a:81', '04:4f:23:9b:e4:2a:81']);
  assert.equal(st.resting, '');
  assert.equal(st.buf, '');
});

test('chunks split anywhere, even mid-word and between CR and LF', () => {
  const text = 'Hello\r\nTOKEN 04:4f:23:9b:e4:2a:81\r\n  still here: 1 of 1 reads\r\nGONE\r\nTOKEN 04:aa:bb:cc\r\n';
  const whole = feed([text]).reads;
  assert.deepEqual(whole, ['04:4f:23:9b:e4:2a:81', '04:4f:23:9b:e4:2a:81', '04:aa:bb:cc']);
  // every way of cutting it in two, and one character at a time, reads the same
  for (let i = 0; i <= text.length; i += 1) assert.deepEqual(feed([text.slice(0, i), text.slice(i)]).reads, whole, `cut at ${i}`);
  assert.deepEqual(feed([...text]).reads, whole);
  // a line with no end yet waits for it
  const st = tokenTextState();
  assert.deepEqual(readTokenText(st, 'TOKEN 04:4f:23:9b'), []);
  assert.deepEqual(readTokenText(st, ':e4:2a:81'), []);
  assert.deepEqual(readTokenText(st, '\r\n'), ['04:4f:23:9b:e4:2a:81']);
});

test('serials: lower case, 4 to 10 hex bytes with colons; anything else is no reading', () => {
  assert.deepEqual(tokenLine('TOKEN 04:4F:23:9B:E4:2A:81'), { read: '04:4f:23:9b:e4:2a:81', resting: '04:4f:23:9b:e4:2a:81' });
  assert.equal(tokenLine('TOKEN 04:4f:23:9b').read, '04:4f:23:9b', '4 bytes');
  assert.equal(tokenLine('TOKEN 01:02:03:04:05:06:07:08:09:0a').read, '01:02:03:04:05:06:07:08:09:0a', '10 bytes');
  for (const bad of ['TOKEN 04:4f:23', 'TOKEN 01:02:03:04:05:06:07:08:09:0a:0b', 'TOKEN 04-4f-23-9b', 'TOKEN 044f239b', 'TOKEN 04:4g:23:9b', 'TOKEN 4:4f:23:9b', 'TOKEN', 'TOKEN 04:4f:23:9b extra', 'token 04:4f:23:9b']) {
    assert.deepEqual(tokenLine(bad, '04:aa:bb:cc'), { read: '', resting: '04:aa:bb:cc' }, bad);
  }
  // the line's own spaces and CR don't matter
  assert.equal(tokenLine('  TOKEN 04:4f:23:9b \r').read, '04:4f:23:9b');
});

test('still here reads the resting token again, and nothing when none rests; GONE forgets it', () => {
  assert.deepEqual(tokenLine('  still here: 9 of 9 reads', ''), { read: '', resting: '' });
  assert.deepEqual(tokenLine('  still here: 9 of 9 reads', '04:aa:bb:cc'), { read: '04:aa:bb:cc', resting: '04:aa:bb:cc' });
  assert.deepEqual(tokenLine('GONE', '04:aa:bb:cc'), { read: '', resting: '' });
  assert.deepEqual(feed(['  still here: 1 of 1 reads\n', 'GONE\n', '  still here: 2 of 2 reads\n']).reads, []);
  // a new token replaces the one resting
  assert.deepEqual(feed(['TOKEN 04:aa:bb:cc\n', 'TOKEN 04:dd:ee:ff\n', 'still here: 1 of 1 reads\n']).reads, ['04:aa:bb:cc', '04:dd:ee:ff', '04:dd:ee:ff']);
});

test('noise lines are ignored and change nothing', () => {
  for (const noise of ['', '   ', 'Hold a token on the reader.', 'Reader found on the I2C0 socket - chip version 0x15', 'GONE now', 'TOKENS 04:aa:bb:cc', 'Traceback (most recent call last):', '\u0000ÿ']) {
    assert.deepEqual(tokenLine(noise, '04:aa:bb:cc'), { read: '', resting: '04:aa:bb:cc' }, JSON.stringify(noise));
  }
  // a very long line with no end is dropped, and the next line still reads
  const st = tokenTextState();
  readTokenText(st, 'x'.repeat(2000));
  assert.equal(st.buf, '');
  assert.deepEqual(readTokenText(st, '\nTOKEN 04:aa:bb:cc\n'), ['04:aa:bb:cc']);
});

test('a token resting on the reader, read once a second, is one tap (the five-second rule)', () => {
  const st = tokenTextState();
  const last = new Map();
  let taps = 0;
  let t = 0;
  const at = (text) => { for (const s of readTokenText(st, text)) if (freshTap(last, s, t)) taps += 1; };
  at('TOKEN 04:aa:bb:cc\n');
  for (let i = 1; i <= 8; i += 1) { t = i * 1000; at(`  still here: ${i} of ${i} reads\n`); }
  assert.equal(taps, 1, 'eight seconds resting: still one tap');
  t = 9000; at('GONE\n');
  t = 20_000; at('TOKEN 04:aa:bb:cc\n');
  assert.equal(taps, 2, 'lifted and put back later: a second tap');
});
