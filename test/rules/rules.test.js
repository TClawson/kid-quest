// Security rules tests. Run with: npm run test:rules (starts the Firestore emulator).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, collection, writeBatch, Timestamp, deleteDoc, query, where } from 'firebase/firestore';

let env;
const FID = 'fam1';

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-kid-quest',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8180 },
  });
});
after(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const as = (uid, email) => env.authenticatedContext(uid, email ? { email, email_verified: true } : {}).firestore();
const allow = (email) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'allowedParents', email), {}));
const anon = () => env.unauthenticatedContext().firestore();
const soon = () => Timestamp.fromMillis(Date.now() + 10 * 60000);

// A family with parent 'mom' and kid device 'ava-tab', set up without rules.
async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'families', FID), { createdBy: 'mom', settings: { pinHash: 'x' } });
    await setDoc(doc(db, 'families', FID, 'members', 'mom'), { role: 'parent' });
    await setDoc(doc(db, 'families', FID, 'members', 'ava-tab'), { role: 'kid', kidId: 'ava' });
    await setDoc(doc(db, 'families', FID, 'kids', 'ava'), { name: 'Ava' });
    await setDoc(doc(db, 'joinCodes', 'KGOOD'), { familyId: FID, role: 'kid', expiresAt: soon() });
    await setDoc(doc(db, 'joinCodes', 'POLD'), { familyId: FID, role: 'parent', expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  });
}

function startFamily(db, uid) {
  const b = writeBatch(db);
  b.set(doc(db, 'families', 'new'), { createdBy: uid, settings: {} });
  b.set(doc(db, 'families', 'new', 'members', uid), { role: 'parent' });
  b.set(doc(db, 'users', uid), { familyId: 'new' });
  return b.commit();
}

test('an allowed parent can create a family with themselves as first member', async () => {
  await allow('dad@example.com');
  await assertSucceeds(startFamily(as('dad', 'Dad@Example.com'), 'dad'));
});

test('strangers cannot start a family, signed in or not', async () => {
  await allow('dad@example.com');
  await assertFails(startFamily(as('stranger', 'stranger@example.com'), 'stranger'));
  await assertFails(startFamily(as('anon-device'), 'anon-device'));
  await assertFails(startFamily(env.authenticatedContext('fake', { email: 'dad@example.com', email_verified: false }).firestore(), 'fake'));
});

test('nobody can read or change the allowed list from the app', async () => {
  await allow('dad@example.com');
  const db = as('dad', 'dad@example.com');
  await assertFails(getDoc(doc(db, 'allowedParents', 'dad@example.com')));
  await assertFails(setDoc(doc(as('x', 'x@example.com'), 'allowedParents', 'x@example.com'), {}));
});

test('nobody can add themselves to an existing family without a code', async () => {
  await seed();
  const db = as('stranger');
  await assertFails(setDoc(doc(db, 'families', FID, 'members', 'stranger'), { role: 'parent' }));
  await assertFails(setDoc(doc(db, 'families', FID, 'members', 'stranger'), { role: 'parent', code: 'NOPE' }));
});

test('a valid kid code lets a device join as a kid, not as a parent', async () => {
  await seed();
  const db = as('ben-tab');
  await assertFails(setDoc(doc(db, 'families', FID, 'members', 'ben-tab'), { role: 'parent', code: 'KGOOD' }));
  const b = writeBatch(db);
  b.set(doc(db, 'families', FID, 'members', 'ben-tab'), { role: 'kid', code: 'KGOOD', kidId: 'ben' });
  b.set(doc(db, 'users', 'ben-tab'), { familyId: FID });
  await assertSucceeds(b.commit());
  await assertSucceeds(setDoc(doc(db, 'families', FID, 'kids', 'ben'), { name: 'Ben' }));
});

test('an expired code does not work', async () => {
  await seed();
  await assertFails(setDoc(doc(as('x'), 'families', FID, 'members', 'x'), { role: 'parent', code: 'POLD' }));
});

test('outsiders cannot read or change family data', async () => {
  await seed();
  for (const db of [as('stranger'), anon()]) {
    await assertFails(getDoc(doc(db, 'families', FID)));
    await assertFails(getDoc(doc(db, 'families', FID, 'kids', 'ava')));
    await assertFails(getDocs(collection(db, 'families', FID, 'days')));
    await assertFails(setDoc(doc(db, 'families', FID, 'kids', 'eve'), { name: 'Eve' }));
  }
});

test('members can read and write kids and days', async () => {
  await seed();
  const db = as('ava-tab');
  await assertSucceeds(getDoc(doc(db, 'families', FID)));
  await assertSucceeds(setDoc(doc(db, 'families', FID, 'days', '2026-11-02_ava'), { date: '2026-11-02', kidId: 'ava', entry: {} }));
  await assertSucceeds(getDocs(collection(db, 'families', FID, 'kids')));
});

test('only parents make join codes, and codes cannot be listed', async () => {
  await seed();
  const code = { familyId: FID, role: 'kid', createdBy: 'ava-tab', expiresAt: soon() };
  await assertFails(setDoc(doc(as('ava-tab'), 'joinCodes', 'KX'), code));
  await assertSucceeds(setDoc(doc(as('mom'), 'joinCodes', 'KY'), { ...code, createdBy: 'mom' }));
  await assertFails(getDocs(collection(as('mom'), 'joinCodes')));
  await assertSucceeds(getDoc(doc(as('anyone'), 'joinCodes', 'KGOOD')));
  await assertFails(getDoc(doc(anon(), 'joinCodes', 'KGOOD')));
});

test('people can only point their own user record at a family they belong to', async () => {
  await seed();
  await assertFails(setDoc(doc(as('stranger'), 'users', 'stranger'), { familyId: FID }));
  await assertFails(setDoc(doc(as('mom'), 'users', 'dad'), { familyId: FID }));
  await assertSucceeds(setDoc(doc(as('mom'), 'users', 'mom'), { familyId: FID }));
});

test('kids cannot remove other members; parents can', async () => {
  await seed();
  await assertFails(deleteDoc(doc(as('ava-tab'), 'families', FID, 'members', 'mom')));
  await assertSucceeds(deleteDoc(doc(as('mom'), 'families', FID, 'members', 'ava-tab')));
});

// ---- living pictures: families/{fid}/art/<kidId>_<pageId>

const art = (rev, more = {}) => ({
  kidId: 'ava', pageId: 'oak-fox', rev, day: '2026-12-16', v: 1, w: 128, h: 118, pal: 'e07b28d0651c', px: 'A'.repeat(6000),
  tag: 'B'.repeat(384), snack: { w: 32, h: 32, pal: 'ff0000', px: 'C'.repeat(348) }, n: 3, b: { body: '#e07b28', tail: '#d0651c' }, ...more,
});
const artRef = (db, id = 'ava_oak-fox') => doc(db, 'families', FID, 'art', id);
const putArt = (db, data, id) => setDoc(artRef(db, id), data);
async function seedArt(rev) {
  await env.withSecurityRulesDisabled((ctx) => setDoc(artRef(ctx.firestore()), art(rev)));
}

test('members keep a living picture under its own id; outsiders cannot', async () => {
  await seed();
  await assertSucceeds(putArt(as('ava-tab'), art(1)));
  await assertSucceeds(getDoc(artRef(as('mom'))));
  await assertSucceeds(getDocs(collection(as('ava-tab'), 'families', FID, 'art')));
  await assertSucceeds(putArt(as('mom'), art(1, { kidId: 'ben', pageId: 'oak-owl' }), 'ben_oak-owl'));
  for (const db of [as('stranger'), anon()]) {
    await assertFails(getDoc(artRef(db)));
    await assertFails(putArt(db, art(2)));
  }
  await assertFails(putArt(as('stranger'), art(1, { pageId: 'oak-owl' }), 'ava_oak-owl'));
});

test('a picture lands only at <kidId>_<pageId>', async () => {
  await seed();
  const db = as('ava-tab');
  await assertFails(putArt(db, art(1), 'ben_oak-fox'));
  await assertFails(putArt(db, art(1), 'ava_oak-owl'));
  await assertFails(putArt(db, art(1), 'ava-oak-fox'));
  await assertFails(putArt(db, art(1, { kidId: 'ben' })));
});

test('only a newer revision replaces a stored picture', async () => {
  await seed();
  await seedArt(3);
  const db = as('ava-tab');
  await assertFails(putArt(db, art(2)), 'older');
  await assertFails(putArt(db, art(3)), 'the same');
  await assertSucceeds(putArt(db, art(4)));
  await assertFails(putArt(as('mom'), art(3)), 'a parent cannot put an older one back either');
  let stored = 0;
  await env.withSecurityRulesDisabled(async (ctx) => { stored = (await getDoc(artRef(ctx.firestore()))).data().rev; });
  assert.equal(stored, 4);
});

test('the revision is a whole number above zero', async () => {
  await seed();
  const db = as('ava-tab');
  for (const rev of [0, -1, 1.5, '2', null]) await assertFails(putArt(db, art(rev)), `rev ${rev}`);
  const { rev, ...noRev } = art(1);
  await assertFails(putArt(db, noRev));
});

test('a picture holds only the art document\'s own fields', async () => {
  await seed();
  const db = as('ava-tab');
  await assertFails(putArt(db, art(1, { name: 'Ava' })));
  await assertFails(putArt(db, art(1, { tasks: [] })));
  for (const k of ['kidId', 'pageId', 'v', 'w', 'h', 'pal', 'px']) {
    const d = art(1); delete d[k];
    await assertFails(putArt(db, d), `without ${k}`);
  }
  await assertSucceeds(putArt(db, art(1, { tag: null, snack: null })), 'no name tag or snack');
  const bare = art(2); for (const k of ['day', 'tag', 'snack', 'n', 'b']) delete bare[k];
  await assertSucceeds(putArt(db, bare), 'the optional fields left out');
  await assertFails(putArt(db, art(3, { snack: { w: 32, h: 32, pal: 'ff0000', px: 'C', extra: 1 } })));
  await assertFails(putArt(db, art(3, { w: '128' })));
  await assertFails(putArt(db, art(3, { px: 12 })));
});

test('pictures are capped in size', async () => {
  await seed();
  const db = as('ava-tab');
  await assertSucceeds(putArt(db, art(1, { px: 'A'.repeat(40000) })), 'px at the cap');
  await assertFails(putArt(db, art(2, { px: 'A'.repeat(40001) })), 'px over the cap');
  await assertFails(putArt(db, art(2, { pal: 'a'.repeat(201) })));
  await assertFails(putArt(db, art(2, { tag: 'B'.repeat(1001) })));
  await assertFails(putArt(db, art(2, { snack: { w: 32, h: 32, pal: 'ff0000', px: 'C'.repeat(4001) } })));
  await assertFails(putArt(db, art(2, { snack: { w: 32, h: 32, pal: 'f'.repeat(201), px: 'C' } })));
  await assertFails(putArt(db, art(2, { day: '2026-12-16 and more' })));
  await assertFails(putArt(db, art(2, { w: 513 })));
  await assertFails(putArt(db, art(2, { b: Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`p${i}`, '#000000'])) })));
  await assertFails(putArt(db, art(2, { kidId: 'k'.repeat(65) }), `${'k'.repeat(65)}_oak-fox`));
});

test('only parents delete a picture', async () => {
  await seed();
  await seedArt(1);
  await assertFails(deleteDoc(artRef(as('ava-tab'))));
  await assertFails(deleteDoc(artRef(as('stranger'))));
  await assertSucceeds(deleteDoc(artRef(as('mom'))));
});

test('after a parent removes a picture, the kid\'s next one lands, and a sibling\'s tablet can read it', async () => {
  await seed();
  await seedArt(3);
  await assertSucceeds(deleteDoc(artRef(as('mom'))));
  await assertSucceeds(putArt(as('ava-tab'), art(4)), 'a new picture after the removal, newer than the removed one');
  await assertSucceeds(getDocs(query(collection(as('ava-tab'), 'families', FID, 'art'), where('kidId', '==', 'ben'))), 'a sibling\'s pictures in one query (a visit)');
});
