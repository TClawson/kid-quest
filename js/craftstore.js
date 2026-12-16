// Where the Craft House keeps the pictures of colored pages that came to life: on this device
// (IndexedDB database `kidquest-craft`, store `art`), never in localStorage, which holds the whole
// family. One row a kid and page, keyed `<kidId>|<pageId>`: { rev, doc }, doc the packed picture
// (craftalive.js artDoc) and rev its revision, the number kid.craft.pages[<id>].a points at. A
// row is only ever replaced by one of the same or a newer revision, and taken away only when a
// parent removed that revision (dropArt). Without IndexedDB (a private
// window, a browser that refuses it) the rows are kept in memory until the page closes, as the
// studio's are (studio-store.js). Nothing from the camera is kept here: only the finished picture.
// On a device synced with a family the same store also holds, under SEND, the pictures still to
// go to the family's cloud (craftsync.js): [{ kidId, pageId, rev, day }].

const DB = 'kidquest-craft';
const STORE = 'art';
const memory = new Map();   // the rows, when there is no database
const held = new Map();     // what this device is known to hold: key to { rev, doc }, or null for nothing
let opening = null;
const SEND = '~send';       // the to-send list's key: no artKey, which always holds a '|'

/** A row's key: a kid and a page. */
export const artKey = (kidId, pageId) => `${kidId}|${pageId}`;

/** The database, opened once; null when there is none to open. */
function open() {
  if (opening) return opening;
  opening = new Promise((resolve) => {
    let req;
    try {
      req = globalThis.indexedDB.open(DB, 1);
    } catch {
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return opening;
}

const isRow = (r) => Boolean(r) && Number.isInteger(r.rev) && r.rev > 0 && Boolean(r.doc) && typeof r.doc === 'object';

/**
 * A kid's picture of a page: { rev, doc }, or null when this device holds none (or it could not
 * be read). Also remembered for heldArt().
 */
export async function loadArt(kidId, pageId) {
  const key = artKey(kidId, pageId);
  const db = await open();
  let row = null;
  if (!db) row = memory.get(key) || null;
  else {
    row = await new Promise((resolve) => {
      try {
        const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  row = isRow(row) ? { rev: row.rev, doc: row.doc } : null;
  held.set(key, row);
  return row;
}

/** What loadArt() or saveArt() last found for a kid and page: { rev, doc }, null (none), or undefined (not looked yet). */
export const heldArt = (kidId, pageId) => held.get(artKey(kidId, pageId));

/**
 * Keeps a picture under its revision. Resolves 'kept', or 'newer' when a newer revision is kept
 * already (it stays, and this one is not kept). Rejects when it could not be kept (a full
 * tablet, a bad revision), so nobody is told it was.
 */
export async function saveArt(kidId, pageId, rev, doc) {
  if (!Number.isInteger(rev) || rev < 1 || !doc || typeof doc !== 'object') throw new Error('not a picture to keep');
  const key = artKey(kidId, pageId);
  const row = { rev, doc };
  const db = await open();
  let answer;
  if (!db) {
    const old = memory.get(key);
    answer = old && old.rev > rev ? 'newer' : 'kept';
    if (answer === 'kept') memory.set(key, row);
  } else {
    answer = await new Promise((resolve, reject) => {
      let said = 'kept';
      try {
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        const get = store.get(key);
        get.onsuccess = () => {
          const old = get.result;
          if (old && Number(old.rev) > rev) { said = 'newer'; return; }
          store.put(row, key);
        };
        tx.oncomplete = () => resolve(said);
        tx.onerror = () => reject(tx.error || new Error('not kept'));
        tx.onabort = () => reject(tx.error || new Error('not kept'));
      } catch (e) {
        reject(e);
      }
    });
  }
  if (answer === 'kept') held.set(key, row);
  else held.delete(key);   // a newer one is there: look again when it is wanted
  return answer;
}

/**
 * A picture a parent removed leaves this device: the row goes when its revision is rev or older.
 * Resolves 'dropped', 'newer' (a newer one is held: it stays) or 'none' (nothing held).
 * Rejects when the store could not be changed.
 */
export async function dropArt(kidId, pageId, rev) {
  const key = artKey(kidId, pageId);
  const db = await open();
  let answer;
  if (!db) {
    const old = memory.get(key);
    answer = !old ? 'none' : old.rev > rev ? 'newer' : 'dropped';
    if (answer === 'dropped') memory.delete(key);
  } else {
    answer = await new Promise((resolve, reject) => {
      let said = 'none';
      try {
        const tx = db.transaction(STORE, 'readwrite');
        const store = tx.objectStore(STORE);
        const get = store.get(key);
        get.onsuccess = () => {
          const old = get.result;
          if (!old) return;
          if (Number(old.rev) > rev) { said = 'newer'; return; }
          said = 'dropped';
          store.delete(key);
        };
        tx.oncomplete = () => resolve(said);
        tx.onerror = () => reject(tx.error || new Error('not dropped'));
        tx.onabort = () => reject(tx.error || new Error('not dropped'));
      } catch (e) {
        reject(e);
      }
    });
  }
  if (answer === 'newer') held.delete(key); else held.set(key, null);
  return answer;
}

/** The device's raw value under a key, or undefined (none, or it could not be read). */
async function readKey(key) {
  const db = await open();
  if (!db) return memory.get(key);
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

/** The pictures still to send to the family's cloud: [{ kidId, pageId, rev, day }] ([] when none). */
export async function loadSend() {
  const list = await readKey(SEND);
  return Array.isArray(list) ? list : [];
}

/** Keeps the to-send list (an empty one is removed). Rejects when it could not be kept. */
export async function saveSend(list) {
  const db = await open();
  if (!db) { if (list.length) memory.set(SEND, list); else memory.delete(SEND); return; }
  await new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      if (list.length) tx.objectStore(STORE).put(list, SEND); else tx.objectStore(STORE).delete(SEND);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('not kept'));
      tx.onabort = () => reject(tx.error || new Error('not kept'));
    } catch (e) {
      reject(e);
    }
  });
}
