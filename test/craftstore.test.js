// The Craft House's device store (js/craftstore.js): Node has no IndexedDB, so this is the memory
// fallback a private window or a refusing browser gets. A row is never replaced by an older
// revision, and keys keep kids and pages apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artKey, loadArt, saveArt, heldArt } from '../js/craftstore.js';

const doc = (mark) => ({ v: 1, w: 2, h: 1, pal: 'ff0000', px: 'EA==', tag: null, snack: null, mark });

test('the memory fallback keeps a picture and gives it back', async () => {
  assert.equal(globalThis.indexedDB, undefined, 'no IndexedDB here');
  assert.equal(heldArt('kid_ava', 'made-up-a'), undefined, 'not looked for yet');
  assert.equal(await loadArt('kid_ava', 'made-up-a'), null);
  assert.equal(heldArt('kid_ava', 'made-up-a'), null, 'looked for: none here');
  assert.equal(await saveArt('kid_ava', 'made-up-a', 1, doc('one')), 'kept');
  assert.deepEqual(await loadArt('kid_ava', 'made-up-a'), { rev: 1, doc: doc('one') });
  assert.deepEqual(heldArt('kid_ava', 'made-up-a'), { rev: 1, doc: doc('one') });
});

test('a newer revision is never replaced by an older one', async () => {
  assert.equal(await saveArt('kid_ava', 'made-up-b', 3, doc('three')), 'kept');
  assert.equal(await saveArt('kid_ava', 'made-up-b', 2, doc('two')), 'newer', 'the older one is not kept');
  assert.deepEqual(await loadArt('kid_ava', 'made-up-b'), { rev: 3, doc: doc('three') });
  assert.equal(await saveArt('kid_ava', 'made-up-b', 4, doc('four')), 'kept', 'a newer one is');
  assert.deepEqual(await loadArt('kid_ava', 'made-up-b'), { rev: 4, doc: doc('four') });
  assert.equal(await saveArt('kid_ava', 'made-up-b', 4, doc('four again')), 'kept', 'the same revision again is kept');
  assert.equal((await loadArt('kid_ava', 'made-up-b')).doc.mark, 'four again');
});

test('a bad revision or no picture is refused, and nothing changes', async () => {
  for (const rev of [0, -1, 1.5, '2', null]) await assert.rejects(saveArt('kid_ava', 'made-up-c', rev, doc('x')), `revision ${rev}`);
  await assert.rejects(saveArt('kid_ava', 'made-up-c', 1, null));
  assert.equal(await loadArt('kid_ava', 'made-up-c'), null);
});

test('keys keep kids and pages apart', async () => {
  assert.equal(artKey('kid_ava', 'made-up-d'), 'kid_ava|made-up-d');
  assert.notEqual(artKey('kid_ava', 'made-up-d'), artKey('kid_ben', 'made-up-d'));
  await saveArt('kid_ava', 'made-up-d', 1, doc('ava d'));
  await saveArt('kid_ben', 'made-up-d', 5, doc('ben d'));
  await saveArt('kid_ava', 'made-up-e', 2, doc('ava e'));
  assert.equal((await loadArt('kid_ava', 'made-up-d')).doc.mark, 'ava d');
  assert.equal((await loadArt('kid_ben', 'made-up-d')).doc.mark, 'ben d');
  assert.equal((await loadArt('kid_ava', 'made-up-e')).doc.mark, 'ava e');
  assert.equal(await loadArt('kid_ben', 'made-up-e'), null, 'Ben has no picture of the other page');
  assert.equal(await saveArt('kid_ava', 'made-up-d', 2, doc('ava d2')), 'kept', "Ben's revision 5 does not hold back Ava's");
});

test('the store never touches localStorage', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../js/craftstore.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /localStorage|sessionStorage/);
  assert.match(src, /'kidquest-craft'/);
  assert.match(src, /const STORE = 'art'/);
});
