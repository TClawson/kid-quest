// Family cloud sync on Firebase. Loaded only when a device joins or uses a
// family, so the app works the same as before for anyone who never does.
//
// Firestore layout (see firestore.rules):
//   families/{fid}                  settings, version, createdBy
//   families/{fid}/members/{uid}    role 'parent' | 'kid', kidId for a kid's device,
//                                   shared: true for a shared screen (all the kids)
//   families/{fid}/kids/{kidId}     one kid: buddy, tasks, items, coins spent
//   families/{fid}/days/{date_kid}  one kid's day: { date, kidId, entry }
//   families/{fid}/art/{kid_page}   one kid's living picture of a page (craftsync.js)
//   users/{uid}                     { familyId }, so a parent's new phone finds the family
//   joinCodes/{code}                { familyId, role, kidId?, shared?, expiresAt }
//
// Three kinds of device join with a code: a parent's phone (code P…, Google
// sign-in), a kid's device (K…, just that kid) and a shared screen (S…, every
// kid, like the buddy station in the kids' room). The rules know only 'parent'
// and 'kid', so a shared screen's code and member keep role 'kid' and add
// shared: true; on the device itself its config says role 'shared'.

import { firebaseConfig } from './firebase-config.js';
import { splitState, joinState, nestFields, planWrites, diffDocs, docAt, stableJson, DELETE, AddTo, Increase } from './store.js';

let fb = null;
let auth = null;
let db = null;

const EMULATOR = (() => { try { return localStorage.getItem('kidquest.emulator') === '1'; } catch { return false; } })();
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_MINUTES = 30;
const BATCH_LIMIT = 400;

// Safe to call from several places at once: they all share one connection.
let connecting = null;
export function connect() {
  connecting ||= (async () => {
    fb = await import('./vendor/firebase.js');
    const config = EMULATOR ? { ...firebaseConfig, projectId: 'demo-kid-quest', apiKey: 'demo-key' } : firebaseConfig;
    const app = fb.initializeApp(config);
    auth = fb.initializeAuth(app, { persistence: fb.indexedDBLocalPersistence, popupRedirectResolver: fb.browserPopupRedirectResolver });
    db = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
    if (EMULATOR) {
      fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      fb.connectFirestoreEmulator(db, '127.0.0.1', 8180);
    }
    await auth.authStateReady();
  })().catch((err) => { connecting = null; throw err; });
  return connecting;
}

export const currentUser = () => auth?.currentUser || null;

// ---------- sign-in ----------

// Parents sign in with Google. Call straight from a tap: browsers block
// sign-in popups that don't follow one.
export async function signInParent() {
  await connect();
  const user = currentUser();
  if (user && !user.isAnonymous) return user;
  if (EMULATOR && window.__kidQuestTestEmail) {
    const email = window.__kidQuestTestEmail;
    const cred = fb.GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true }));
    return (await fb.signInWithCredential(auth, cred)).user;
  }
  return (await fb.signInWithPopup(auth, new fb.GoogleAuthProvider())).user;
}

// A kid's device signs in without an account; the join code is what lets it in.
export async function signInDevice() {
  await connect();
  return currentUser() || (await fb.signInAnonymously(auth)).user;
}

export async function signOutDevice() {
  await connect();
  await fb.signOut(auth);
}

// ---------- paths ----------

const familyRef = (fid) => fb.doc(db, 'families', fid);
const memberRef = (fid, uid) => fb.doc(db, 'families', fid, 'members', uid);
const kidsCol = (fid) => fb.collection(db, 'families', fid, 'kids');
const daysCol = (fid) => fb.collection(db, 'families', fid, 'days');

function refFor(fid, path) {
  if (path === 'family') return familyRef(fid);
  const [kind, id] = path.split('/');
  return fb.doc(db, 'families', fid, kind, id);
}

// Firestore refuses undefined values; JSON drops them.
const clean = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// ---------- families ----------

// The family this signed-in person already belongs to, if any.
export async function findFamily() {
  const user = currentUser();
  if (!user) return null;
  const u = await fb.getDocFromServer(fb.doc(db, 'users', user.uid));
  const familyId = u.exists() ? u.data().familyId : null;
  if (!familyId) return null;
  const m = await fb.getDocFromServer(memberRef(familyId, user.uid));
  return m.exists() ? { familyId, role: m.data().role, kidId: m.data().kidId || null } : null;
}

// Start a family from this device's data. The signed-in parent becomes its first member.
export async function createFamily(state) {
  const user = currentUser();
  const parts = splitState(state);
  const fid = fb.doc(fb.collection(db, 'families')).id;
  const batch = fb.writeBatch(db);
  batch.set(familyRef(fid), { ...clean(parts.family), createdBy: user.uid, createdAt: fb.Timestamp.now() });
  batch.set(memberRef(fid, user.uid), { role: 'parent', name: user.displayName || user.email || 'Parent', joinedAt: fb.Timestamp.now() });
  batch.set(fb.doc(db, 'users', user.uid), { familyId: fid });
  await batch.commit();
  const kidIds = Object.keys(parts.kids);
  await upload(fid, parts, kidIds);
  await verify(fid, parts, kidIds);
  return { familyId: fid, role: 'parent', kidId: null };
}

const PREFIX = { parent: 'P', kid: 'K', shared: 'S' };

/** What a code is for, from its first letter: 'parent', 'kid', 'shared' or null. */
export function codeRole(code) {
  return Object.keys(PREFIX).find((role) => PREFIX[role] === String(code || '')[0]) || null;
}

export function normalizeCode(text) {
  return String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// role: 'parent', 'kid' or 'shared'. A shared screen's code is stored as a kid
// code with shared: true (the rules allow only 'parent' and 'kid').
export async function makeJoinCode(fid, role, kidId = null) {
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  const code = (PREFIX[role] || 'K') + [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
  const shared = role === 'shared';
  await fb.writeBatch(db).set(fb.doc(db, 'joinCodes', code), {
    familyId: fid, role: shared ? 'kid' : role, kidId: shared ? null : kidId || null, createdBy: currentUser().uid,
    ...(shared ? { shared: true } : {}),
    expiresAt: fb.Timestamp.fromMillis(Date.now() + CODE_MINUTES * 60000),
  }).commit();
  return code;
}

/**
 * What a code stored on the server lets a device join as: 'parent', 'kid' or
 * 'shared', or null when its first letter and the server's copy disagree (an
 * S code must be a kid code with shared: true; a K code must not be shared).
 * The server's copy decides: the letter alone is never trusted.
 */
export function storedCodeRole(code, c) {
  const role = c?.role === 'parent' ? 'parent' : c?.role === 'kid' ? (c.shared === true ? 'shared' : 'kid') : null;
  return role && role === codeRole(code) ? role : null;
}

// The code from the server, with what it is for (c.as), or null if it is
// wrong, expired or not what its first letter says.
async function lookupCode(code) {
  const snap = await fb.getDocFromServer(fb.doc(db, 'joinCodes', code));
  if (!snap.exists()) return null;
  const c = snap.data();
  const as = storedCodeRole(code, c);
  return as && c.expiresAt.toMillis() > Date.now() ? { ...c, as } : null;
}

const badCode = () => Object.assign(new Error('That code is wrong or has expired.'), { code: 'bad-code' });

// A shared screen's member document. Its role stays 'kid' for the rules.
const sharedMember = (code) => ({ role: 'kid', shared: true, kidId: null, name: 'Shared screen', code, joinedAt: fb.Timestamp.now() });

// Join a family with a code. On a kid's device this device's one kid (and all
// their days) is uploaded, unless the family already has that kid. A shared
// screen uploads nothing, whatever kids it holds: it gets every kid from the family.
// Throws Error with .code: 'bad-code' | 'which-kid' | 'check-failed'.
export async function joinFamily(code, state) {
  const user = currentUser();
  const c = await lookupCode(code);
  if (!c) throw badCode();
  const fid = c.familyId;
  if (c.as === 'shared') {
    const batch = fb.writeBatch(db);
    batch.set(memberRef(fid, user.uid), sharedMember(code));
    batch.set(fb.doc(db, 'users', user.uid), { familyId: fid });
    await batch.commit();
    return { familyId: fid, role: 'shared', kidId: null };
  }
  let kidId = null;
  if (c.role === 'kid') {
    // a code made for a kid already in the family must match this device's kid,
    // or joining would upload this device's kid as a second copy
    if (c.kidId && state.kids.length === 1 && state.kids[0].id !== c.kidId) {
      throw Object.assign(new Error(`This code is for a kid who is already in the family, and this device's ${state.kids[0].name || 'kid'} is a different kid. Ask a parent for a code for a new kid instead.`), { code: 'which-kid' });
    }
    if (state.kids.length === 1) kidId = state.kids[0].id;
    else if (!state.kids.length && c.kidId) kidId = c.kidId;
    else throw Object.assign(new Error('This device needs exactly one kid to join as a kid’s device.'), { code: 'which-kid' });
  }
  const batch = fb.writeBatch(db);
  batch.set(memberRef(fid, user.uid), {
    role: c.role, code, kidId, joinedAt: fb.Timestamp.now(),
    name: c.role === 'parent' ? (user.displayName || user.email || 'Parent') : (state.kids[0]?.name || 'Kid'),
  });
  batch.set(fb.doc(db, 'users', user.uid), { familyId: fid });
  await batch.commit();
  if (c.role === 'kid' && state.kids.length) {
    const already = await fb.getDocFromServer(fb.doc(kidsCol(fid), kidId));
    if (!already.exists()) {
      const parts = splitState(state);
      await upload(fid, parts, [kidId]);
      await verify(fid, parts, [kidId]);
    }
  }
  return { familyId: fid, role: c.role, kidId };
}

// A device already in a family (a kid's device or a shared screen) joins again
// with a new kid code or shared code, in place of its join: same anonymous
// account, nothing uploaded. names: kid id -> name, for the member document.
// Nothing changes unless the new code checks out on the server first. In another
// family, leaving and joining are one batch, all or nothing. In the same family
// the member document has to be replaced (the rules let only a parent change one,
// but anyone delete their own and create one with a valid code), so it is
// deleted and then created again; the code was checked just before, so the
// create can only fail if the connection drops in between, and then trying the
// same code again finishes it (see familySwitchGo in sync-ui.js).
// Throws Error with .code: 'bad-code' | 'parent-code' | 'new-kid-code' | 'half-done'.
export async function switchFamily(code, oldFamilyId, names = {}) {
  const user = currentUser();
  const c = await lookupCode(code);
  if (!c) throw badCode();
  if (c.as === 'parent') throw Object.assign(new Error('parent code'), { code: 'parent-code' });
  // a kid code for "a kid whose progress is on that device" would upload this device's
  // kid; switching uploads nothing, so it needs a code made for a kid already in the family
  if (c.as === 'kid' && !c.kidId) throw Object.assign(new Error('new kid code'), { code: 'new-kid-code' });
  const fid = c.familyId;
  const member = c.as === 'shared' ? sharedMember(code)
    : { role: 'kid', code, kidId: c.kidId, name: names[c.kidId] || 'Kid', joinedAt: fb.Timestamp.now() };
  const join = fb.writeBatch(db);
  join.set(memberRef(fid, user.uid), member);
  join.set(fb.doc(db, 'users', user.uid), { familyId: fid });
  if (oldFamilyId && oldFamilyId !== fid) {
    join.delete(memberRef(oldFamilyId, user.uid));
    await join.commit();
  } else {
    await fb.writeBatch(db).delete(memberRef(fid, user.uid)).commit();
    try {
      await join.commit();
    } catch (err) {
      throw Object.assign(new Error('half done'), { code: 'half-done', cause: err });
    }
  }
  return { familyId: fid, role: c.as, kidId: c.as === 'kid' ? c.kidId : null };
}

// Write these kids and all their days, a few hundred documents per batch.
async function upload(fid, parts, kidIds) {
  const ops = [];
  for (const id of kidIds) ops.push([fb.doc(kidsCol(fid), id), parts.kids[id]]);
  for (const [id, day] of Object.entries(parts.days)) {
    if (kidIds.includes(day.kidId)) ops.push([fb.doc(daysCol(fid), id), day]);
  }
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = fb.writeBatch(db);
    for (const [ref, data] of ops.slice(i, i + BATCH_LIMIT)) batch.set(ref, clean(data));
    await batch.commit();
  }
}

// Read the uploaded kids and days back from the server and compare them with
// what this device holds. Throws if anything differs.
async function verify(fid, parts, kidIds) {
  for (const id of kidIds) {
    const kid = await fb.getDocFromServer(fb.doc(kidsCol(fid), id));
    if (!kid.exists() || stableJson(kid.data()) !== stableJson(clean(parts.kids[id]))) {
      throw Object.assign(new Error('The cloud copy did not match this device.'), { code: 'check-failed' });
    }
    const snap = await fb.getDocsFromServer(fb.query(daysCol(fid), fb.where('kidId', '==', id)));
    const local = Object.entries(parts.days).filter(([, d]) => d.kidId === id);
    const remote = new Map(snap.docs.map((d) => [d.id, d.data()]));
    const same = local.length === remote.size && local.every(([dayId, d]) => stableJson(remote.get(dayId)) === stableJson(clean(d)));
    if (!same) throw Object.assign(new Error('The cloud copy did not match this device.'), { code: 'check-failed' });
  }
}

// ---------- live sync ----------

let unsubs = [];
let pending = 0;

// Listen to the family and call onState(state) with the joined state whenever
// it changes here or on another device. A kid's device listens only to its own
// kid; a parent's phone and a shared screen listen to every kid.
// onStatus({ pending, error }) reports unsent writes and errors.
export function startSync({ familyId, role, kidId }, { onState, onStatus = () => {} }) {
  stopSync();
  const parts = { family: null, device: {}, kids: {}, days: {} };
  const ready = { family: false, kids: false, days: false };
  // Whether each part last came from the server or only from this device's own
  // copy, which may be days old. One-time repairs wait for the server (see
  // stampAllowance in app.js), so they never run on an old copy.
  const fresh = { family: false, kids: false, days: false };
  let timer = 0;
  const emit = () => {
    if (!Object.values(ready).every(Boolean)) return;
    clearTimeout(timer);
    timer = setTimeout(() => onState(joinState(parts), { fromServer: Object.values(fresh).every(Boolean) }), 30);
  };
  const seen = (key, snap) => { fresh[key] = !snap.metadata.fromCache; };
  // metadata changes too, to hear when a copy from the device is confirmed by the server
  const META = { includeMetadataChanges: true };
  const fail = (err) => { console.error('Kid Quest sync', err); onStatus({ pending, error: err.code || err.message }); };
  const collect = (key) => (snap) => {
    seen(key, snap);
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') delete parts[key][ch.doc.id];
      else parts[key][ch.doc.id] = ch.doc.data();
    }
    ready[key] = true;
    emit();
  };

  unsubs.push(fb.onSnapshot(familyRef(familyId), META, (snap) => {
    seen('family', snap);
    parts.family = snap.data() || {};
    ready.family = true;
    emit();
  }, fail));
  if (role === 'kid') {
    unsubs.push(fb.onSnapshot(fb.doc(kidsCol(familyId), kidId), META, (snap) => {
      seen('kids', snap);
      parts.kids = snap.exists() ? { [kidId]: snap.data() } : {};
      ready.kids = true;
      emit();
    }, fail));
    unsubs.push(fb.onSnapshot(fb.query(daysCol(familyId), fb.where('kidId', '==', kidId)), META, collect('days'), fail));
  } else {
    unsubs.push(fb.onSnapshot(kidsCol(familyId), META, collect('kids'), fail));
    unsubs.push(fb.onSnapshot(daysCol(familyId), META, collect('days'), fail));
  }
}

// Every kid's name, buddy (with outfit and what it owns), gear, ornaments found, December presents (so a giver can change theirs), best exercise streak, game scores, living pictures' revisions and the coloring pages on their rack in the family, for visiting buddies
// on a kid's device, which otherwise only loads its own kid. daily, startDate and tasks let the device work out how
// the whole family did each day (familygarden.js grows the village from that).
// A kid's living pictures for a visit to their preserve (craftsync.js): each page alive and its revision, { <pageId>: rev }.
const alivePages = (pages) => Object.fromEntries(Object.entries(pages || {}).filter(([, e]) => Number(e?.a) > 0).map(([id, e]) => [id, Number(e.a)]));

// The pages on a kid's rack that their document lists: found ones and ones a sibling shared (craftrack.js).
const foundPages = (craft) => [...new Set([...Object.keys(craft?.pages || {}), ...Object.keys(craft?.shared || {})])];

export function watchBuddies(familyId, onBuddies) {
  unsubs.push(fb.onSnapshot(kidsCol(familyId), (snap) => {
    onBuddies(snap.docs.map((d) => {
      const k = d.data();
      return { id: d.id, name: k.name, color: k.color, buddy: k.buddy, owned: k.owned || [], exBest: k.exBest || 0, today: k.today || null, milestone: k.milestone || null, playBest: k.playBest || {}, gameBests: k.gameBests || null, daily: k.daily || {}, startDate: k.startDate || null, tasks: k.tasks || [], buddyOwned: k.buddyOwned || {}, xmasFound: k.xmas?.found || [], xmasGifts: k.xmasGifts || {}, craftPages: alivePages(k.craft?.pages), craftFound: foundPages(k.craft), benchFound: k.craft?.found || {}, benchStarted: Boolean(k.craft?.starter), pirate: k.pirate || null };
    }));
  }, (err) => console.error('Kid Quest buddies', err)));
}

// A kid cheers another kid's milestone: one field on that kid's document,
// cheers[milestoneId][fromKidId] = { name, at, what }. Works offline like any save.
export function sendCheer(familyId, toKidId, milestoneId, fromKidId, cheer) {
  const batch = fb.writeBatch(db);
  batch.update(fb.doc(kidsCol(familyId), toKidId), new fb.FieldPath('cheers', milestoneId, fromKidId), cheer);
  return batch.commit();
}

// December: a present wrapped for a sibling (xmasgifts.js), put under their tree: one field on that
// kid's document, xmasGifts[giftId]. Works offline like any save.
export function sendGift(familyId, toKidId, gift) {
  const batch = fb.writeBatch(db);
  batch.update(fb.doc(kidsCol(familyId), toKidId), new fb.FieldPath('xmasGifts', gift.id), clean(gift));
  return batch.commit();
}

// A coloring page shared with a sibling (craftrack.js): one field on that kid's document,
// craft.shared[pageId] = { from, d }. Works offline like any save.
export function sharePage(familyId, toKidId, pageId, entry) {
  const batch = fb.writeBatch(db);
  batch.update(fb.doc(kidsCol(familyId), toKidId), new fb.FieldPath('craft', 'shared', pageId), clean(entry));
  return batch.commit();
}

// A brother or sister gives a kid one material from their jar (craftbench.js): one more in the
// kid's jar (an increment, so it adds to whatever else lands meanwhile) and a note of the gift.
export function giveMaterial(familyId, toKidId, mat, key, entry) {
  const batch = fb.writeBatch(db);
  batch.update(fb.doc(kidsCol(familyId), toKidId), new fb.FieldPath('craft', 'got', mat), fb.increment(1), new fb.FieldPath('craft', 'gifts', key), clean(entry));
  return batch.commit();
}

// One kid's living picture of a page (craftsync.js), written on its own. Resolves once the
// server has it (offline it waits); rejects when the rules refuse it (an older revision, or the
// art rule not published yet).
export function putArt(familyId, id, data) {
  const batch = fb.writeBatch(db);
  batch.set(fb.doc(db, 'families', familyId, 'art', id), clean(data));
  return batch.commit();
}

// One art document from the server: its data, or null when there is none.
export async function getArt(familyId, id) {
  const snap = await fb.getDocFromServer(fb.doc(db, 'families', familyId, 'art', id));
  return snap.exists() ? snap.data() : null;
}

// One kid's art documents from the server (a visit to their preserve): [data].
export async function listArt(familyId, kidId) {
  const snap = await fb.getDocsFromServer(fb.query(fb.collection(db, 'families', familyId, 'art'), fb.where('kidId', '==', kidId)));
  return snap.docs.map((d) => d.data());
}

// A parent removes a living picture (the rules let only parents delete). Resolves once the server
// has it (offline it waits).
export function deleteArt(familyId, id) {
  const batch = fb.writeBatch(db);
  batch.delete(fb.doc(db, 'families', familyId, 'art', id));
  return batch.commit();
}

export function stopSync() {
  unsubs.forEach((u) => u());
  unsubs = [];
}

// Send what changed in one save. Works offline: Firestore keeps the writes on
// the device and sends them when it is back online.
// What to send is worked out by planWrites (js/store.js); this runs it.
// Documents this device has just created and the server hasn't confirmed yet.
// A change to one of them right away (a kid added, then their day summary
// saved a moment later) is sent as a set of just those fields instead of an
// update, since an update can reach the server before the document exists.
const creating = new Map(); // path -> pending creates

// DELETE markers from nestFields become Firestore deletes, and AddTo / Increase
// (purchases, see mergeSafe in store.js) become arrayUnion / increment.
const sentinel = (v) => {
  if (v === DELETE) return fb.deleteField();
  if (v instanceof AddTo) return fb.arrayUnion(...v.items);
  if (v instanceof Increase) return fb.increment(v.by);
  return v;
};
const withDeletes = (v) => {
  if (v === DELETE || v instanceof AddTo || v instanceof Increase) return sentinel(v);
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withDeletes(x)]));
};

export function writeChanges(familyId, changes, before, after, onStatus = () => {}) {
  const plan = planWrites(changes, before, after, new Set(creating.keys()));
  const created = plan.filter((w) => w.op === 'merge' && w.path !== 'family').map((w) => w.path);
  const opFor = (w, op = w.op) => {
    const ref = refFor(familyId, w.path);
    if (op === 'merge') return (b) => b.set(ref, w.data, { merge: true });
    if (op === 'delete') return (b) => b.delete(ref);
    if (op === 'patch') {
      const data = withDeletes(nestFields(w.fields));
      const mergeFields = w.fields.map(([p]) => new fb.FieldPath(...p));
      return (b) => b.set(ref, data, { mergeFields });
    }
    const args = w.fields.flatMap(([p, v]) => [new fb.FieldPath(...p), sentinel(v)]);
    return (b) => b.update(ref, ...args);
  };
  const ops = plan.map((w) => opFor(w));
  created.forEach((path) => creating.set(path, (creating.get(path) || 0) + 1));
  const done = () => created.forEach((path) => { const n = (creating.get(path) || 1) - 1; if (n > 0) creating.set(path, n); else creating.delete(path); });
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = fb.writeBatch(db);
    ops.slice(i, i + BATCH_LIMIT).forEach((op) => op(batch));
    pending += 1;
    onStatus({ pending });
    const commit = batch.commit();
    if (i + BATCH_LIMIT >= ops.length) commit.finally(done).catch(() => {});
    commit
      .catch((err) => {
        // An update fails if another device removed that document meanwhile:
        // send the same changed fields again as a merging set, which works
        // either way. Never the whole document: this device's copy may be days
        // old, and writing all of it once put every kid's purchases back to
        // early November (2026-11-10).
        console.error('Kid Quest save', err);
        const again = fb.writeBatch(db);
        for (const w of plan.slice(i, i + BATCH_LIMIT)) opFor(w, w.op === 'update' ? 'patch' : w.op)(again);
        return again.commit();
      })
      .catch((err) => onStatus({ pending, error: err.code || err.message }))
      .finally(() => { pending -= 1; onStatus({ pending }); });
  }
}

// Every change between two splitState views, for writes queued before sync started.
export const changesBetween = (before, after) => diffDocs(before, after);
