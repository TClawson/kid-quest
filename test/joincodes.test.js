// Join codes (js/cloud.js): what a code's first letter says it is for, and
// whether the server's copy of the code agrees. A shared screen's code is kept
// as a kid code with shared: true, since firestore.rules know only 'parent' and 'kid'.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeRole, storedCodeRole, normalizeCode } from '../js/cloud.js';

test('the first letter says what a code is for', () => {
  assert.equal(codeRole('PABCD2345'), 'parent');
  assert.equal(codeRole('KABCD2345'), 'kid');
  assert.equal(codeRole('SABCD2345'), 'shared');
  assert.equal(codeRole('XABCD2345'), null);
  assert.equal(codeRole(''), null);
  assert.equal(codeRole(undefined), null);
  assert.equal(codeRole(normalizeCode('sabc-d234')), 'shared');
});

test('a shared code counts only when the server copy is a kid code with shared: true', () => {
  assert.equal(storedCodeRole('SABCD2345', { role: 'kid', shared: true, kidId: null }), 'shared');
  assert.equal(storedCodeRole('SABCD2345', { role: 'kid', kidId: null }), null, 'the letter alone is not trusted');
  assert.equal(storedCodeRole('SABCD2345', { role: 'kid', shared: 'yes' }), null);
  assert.equal(storedCodeRole('SABCD2345', { role: 'parent', shared: true }), null);
});

test('kid and parent codes work as before', () => {
  // a kid code made before shared screens existed has no shared field
  assert.equal(storedCodeRole('KABCD2345', { role: 'kid', kidId: 'kid_ava' }), 'kid');
  assert.equal(storedCodeRole('KABCD2345', { role: 'kid', kidId: null, shared: false }), 'kid');
  assert.equal(storedCodeRole('PABCD2345', { role: 'parent' }), 'parent');
  // a code whose letter and server copy disagree is refused
  assert.equal(storedCodeRole('KABCD2345', { role: 'kid', shared: true }), null);
  assert.equal(storedCodeRole('KABCD2345', { role: 'parent' }), null);
  assert.equal(storedCodeRole('PABCD2345', { role: 'kid' }), null);
  assert.equal(storedCodeRole('KABCD2345', null), null);
});
