// The Craft House's living pictures in the family's cloud, so a new or reset tablet gets its
// animals back and a parent's phone or the shared screen shows them. Only on a device synced with
// a family (cloudCfg); any other device keeps its pictures on itself alone (craftstore.js).
//
// Each kid's picture of a page is one document families/{fid}/art/<kidId>_<pageId> (artUpload:
// { kidId, pageId, rev, day, v, ...the art doc's own fields }), written on its own once the
// picture is kept on the device (artKept), never with the kid document, which carries only the
// index kid.craft.pages[<id>].a (craftalive.js). The rules (firestore.rules) refuse a revision
// no newer than the one stored, so an older picture never replaces a newer one there either.
// A write not yet confirmed stays on the device's to-send list (craftstore.js loadSend) and is
// sent again on the next start and when the connection comes back; a refused write whose
// picture (or a newer one) is on the server already is done. Nothing is said to the kid.
//
// followArt: when the index says a page is alive at a revision this device does not hold, that
// one document is fetched from the server and kept (saveArt keeps it only when no newer one is
// held); the rack and the preserve are drawn again. A kid's device follows only its own kid.
// When the index says a page is no longer alive (a parent removed it: a 0, r the removed
// revision, craftalive.js removeAlive) the held picture of that revision or older is dropped.
//
// A visit to a sibling's preserve (preservevisit.js) fetches their pictures this device lacks in
// one query (visitArt), kept in the store like any picture so the next visit is instant. A
// parent's removal (removeArt) deletes the cloud document and this device's copy.

import { state, cloud, cloudCfg, ui, render } from './ctx.js';
import { loadArt, heldArt, saveArt, dropArt, loadSend, saveSend } from './craftstore.js';

// ---------- the documents (pure) ----------

/** An art document's id: the kid and the page. */
export const artId = (kidId, pageId) => `${kidId}_${pageId}`;

/** The art doc's own fields (craftalive.js artDoc: pagescan.js pack, n, b), the only ones sent besides who, which and when. */
export const ART_FIELDS = ['v', 'w', 'h', 'pal', 'px', 'tag', 'snack', 'n', 'b'];

/** The document a kept picture is sent as. Undefined fields are left out. */
export function artUpload(kidId, pageId, rev, day, doc) {
  const out = { kidId, pageId, rev, day };
  for (const k of ART_FIELDS) if (doc?.[k] !== undefined) out[k] = doc[k];
  return out;
}

/** A document from the cloud as a picture to keep for that kid and page: { rev, doc }, or null when it is not one. */
export function artFromCloud(data, kidId, pageId) {
  if (!data || data.kidId !== kidId || data.pageId !== pageId || !Number.isInteger(data.rev) || data.rev < 1) return null;
  if (!Number.isInteger(data.w) || !Number.isInteger(data.h) || typeof data.pal !== 'string' || typeof data.px !== 'string') return null;
  const doc = {};
  for (const k of ART_FIELDS) if (data[k] !== undefined) doc[k] = data[k];
  return { rev: data.rev, doc };
}

const aliveAt = (kid, id) => Number(kid?.craft?.pages?.[id]?.a) || 0;

/** Whose pictures this device follows: on a kid's device only its own kid, else every kid. */
export const followed = (kids, cfg) => (kids || []).filter((k) => cfg?.role !== 'kid' || k.id === cfg.kidId);

/**
 * The pictures to fetch: [{ kidId, pageId, rev }] for every page alive (index rev > 0) whose
 * picture this device holds older or not at all. held(kidId, pageId) is { rev } or null; a page
 * not looked for yet (undefined) is left for later.
 */
export function artToFetch(kids, held) {
  const out = [];
  for (const kid of kids || []) {
    for (const pageId of Object.keys(kid?.craft?.pages || {})) {
      const rev = aliveAt(kid, pageId); if (!rev) continue;
      const h = held(kid.id, pageId);
      if (h === undefined) continue;
      if (!h || (Number(h.rev) || 0) < rev) out.push({ kidId: kid.id, pageId, rev });
    }
  }
  return out;
}

/**
 * The held pictures to drop: [{ kidId, pageId, rev }] for every page whose entry says it is no
 * longer alive (a 0) and was removed at a revision (r) no older than the one held. A picture held
 * newer than the removed one stays. held as for artToFetch.
 */
export function artToDrop(kids, held) {
  const out = [];
  for (const kid of kids || []) {
    for (const [pageId, e] of Object.entries(kid?.craft?.pages || {})) {
      const r = Number(e?.r) || 0;
      if (aliveAt(kid, pageId) || !r) continue;
      const h = held(kid.id, pageId);
      if (h && (Number(h.rev) || 0) <= r) out.push({ kidId: kid.id, pageId, rev: r });
    }
  }
  return out;
}

const same = (a, b) => a.kidId === b.kidId && a.pageId === b.pageId;

/** The to-send list with this picture on it: it replaces an older one of the same kid and page, never a newer one. */
export function queued(list, e) {
  const old = list.find((x) => same(x, e));
  if (old && old.rev >= e.rev) return list;
  return [...list.filter((x) => !same(x, e)), { kidId: e.kidId, pageId: e.pageId, rev: e.rev, day: e.day || null }];
}

/** The to-send list once this picture is on the server: it and any older one of the same kid and page are off it. */
export const unqueued = (list, e) => list.filter((x) => !same(x, e) || x.rev > e.rev);

// ---------- sending ----------

let editing = Promise.resolve();
/** Changes the to-send list, one change at a time. */
const editSend = (fn) => (editing = editing.then(async () => saveSend(fn(await loadSend()))).catch((err) => console.warn('Kid Quest art list', err?.message || err)));

const sending = new Set();   // kid|page|rev being sent now (a write offline waits for the connection)
const mod = () => (cloudCfg && cloud?.ready ? cloud.mod : null);

/** craftlens.js kept a picture (keepArt): onto the to-send list, and off to the family. */
export async function artKept(kidId, pageId, rev, day) {
  if (!cloudCfg || !kidId || !pageId || !rev) return;
  await editSend((list) => queued(list, { kidId, pageId, rev, day }));
  sendQueued();
}

/** Sends every picture on the to-send list (once connected; each one once at a time). */
export async function sendQueued() {
  if (!mod()) return;
  for (const e of await loadSend()) sendOne(e);
}

async function sendOne(e) {
  const m = mod(); if (!m) return;
  const key = `${e.kidId}|${e.pageId}|${e.rev}`;
  if (sending.has(key)) return;
  sending.add(key);
  try {
    const row = await loadArt(e.kidId, e.pageId);
    if (!row) return;   // not readable just now: the next start tries again
    if (row.rev === e.rev) {
      const id = artId(e.kidId, e.pageId);
      try {
        await m.putArt(cloudCfg.familyId, id, artUpload(e.kidId, e.pageId, e.rev, e.day, row.doc));
      } catch (err) {
        // refused: done if this picture (sent before) or a newer one is there already
        const there = await m.getArt(cloudCfg.familyId, id).catch(() => null);
        if (!(Number(there?.rev) >= e.rev)) throw err;
      }
    }
    await editSend((list) => unqueued(list, e));
  } catch (err) {
    console.warn('Kid Quest art not sent yet', err?.code || err?.message || err);
  } finally {
    sending.delete(key);
  }
}

// ---------- following ----------

const asked = new Map();      // kid|page to { rev, done, at, wait }: what the server last answered for that revision
const fetching = new Set();
const FIRST_WAIT = 15000;     // a picture not on the server yet (on its way from the device that kept it) is asked
const LAST_WAIT = 600000;     // for again after this, twice as long each time, up to LAST_WAIT
let redrawing = 0;

const redraw = () => {
  clearTimeout(redrawing);
  redrawing = setTimeout(() => { if (ui.view === 'rack' || ui.view === 'preserve') render(); }, 50);
};

/** Fetches the pictures the kid documents say are alive and this device lacks (next: the family's state). */
export async function followArt(next = state) {
  const m = mod(); if (!m || !next) return;
  const kids = followed(next.kids, cloudCfg);
  // look in the device's store first for the pages not looked for yet
  const look = [];
  for (const kid of kids) for (const id of Object.keys(kid.craft?.pages || {})) if (aliveAt(kid, id) && heldArt(kid.id, id) === undefined) look.push(loadArt(kid.id, id));
  await Promise.all(look);
  dropRemoved(kids);
  const now = Date.now();
  for (const want of artToFetch(kids, heldArt)) {
    const key = `${want.kidId}|${want.pageId}`;
    const a = asked.get(key);
    if (fetching.has(key) || (a && a.rev >= want.rev && (a.done || now < a.at + a.wait))) continue;
    fetchOne(m, want, key, a && a.rev === want.rev ? a.wait : 0);
  }
}

async function fetchOne(m, want, key, waited) {
  fetching.add(key);
  try {
    const art = artFromCloud(await m.getArt(cloudCfg.familyId, artId(want.kidId, want.pageId)), want.kidId, want.pageId);
    const done = Boolean(art && art.rev >= want.rev);
    const wait = done ? 0 : Math.min(waited ? waited * 2 : FIRST_WAIT, LAST_WAIT);
    asked.set(key, { rev: want.rev, done, at: Date.now(), wait });
    if (!done) setTimeout(() => followArt(), wait + 100);
    if (art && (await saveArt(want.kidId, want.pageId, art.rev, art.doc)) === 'kept') redraw();
  } catch (err) {
    // refused (the rule not published yet): not again this session; offline: again when back
    if (err?.code === 'permission-denied') asked.set(key, { rev: want.rev, done: true, at: Date.now(), wait: 0 });
    console.warn('Kid Quest art not fetched', err?.code || err?.message || err);
  } finally {
    fetching.delete(key);
  }
}

/** The pictures a parent removed leave this device (the store and the to-send list); the screens are drawn again. */
async function dropRemoved(kids) {
  const look = [];
  for (const kid of kids) for (const [id, e] of Object.entries(kid.craft?.pages || {})) if (!aliveAt(kid, id) && e?.r && heldArt(kid.id, id) === undefined) look.push(loadArt(kid.id, id));
  await Promise.all(look);
  for (const e of artToDrop(kids, heldArt)) {
    try {
      await editSend((list) => unqueued(list, e));
      if ((await dropArt(e.kidId, e.pageId, e.rev)) === 'dropped') redraw();
    } catch (err) {
      console.warn('Kid Quest art not dropped', err?.message || err);
    }
  }
}

// ---------- visits and removals ----------

const visits = new Map();   // kid to { revs, status }: what a visit fetched this session

/**
 * A visit to kid's preserve: the pictures alive in their index (kid.craft.pages) that this device
 * does not hold are fetched in one query and kept. Resolves 'here' (every one held), 'none' (no
 * family cloud: only what is held), or 'failed' (offline, refused). onArrive() is called when a
 * picture is kept.
 */
export async function visitArt(kid, onArrive = () => {}) {
  if (!kid) return 'none';
  const ids = Object.keys(kid.craft?.pages || {}).filter((id) => aliveAt(kid, id));
  await Promise.all(ids.filter((id) => heldArt(kid.id, id) === undefined).map((id) => loadArt(kid.id, id)));
  const want = artToFetch([kid], heldArt);
  if (!want.length) return 'here';
  const m = mod(); if (!m) return 'none';
  const sign = want.map((w) => `${w.pageId}:${w.rev}`).join(',');
  const was = visits.get(kid.id);
  if (was?.sign === sign && was.status === 'failed' && Date.now() < was.at + 30000) return 'failed';
  try {
    const docs = await m.listArt(cloudCfg.familyId, kid.id);
    for (const w of want) {
      const data = docs.find((d) => d?.pageId === w.pageId);
      const art = artFromCloud(data, kid.id, w.pageId);
      if (!art) continue;
      const doc = typeof data.day === 'string' ? { ...art.doc, day: data.day } : art.doc;
      if ((await saveArt(kid.id, w.pageId, art.rev, doc)) === 'kept') onArrive(w.pageId);
    }
    const left = artToFetch([kid], heldArt).length;
    visits.set(kid.id, { sign, status: left ? 'failed' : 'here', at: Date.now() });
    return left ? 'failed' : 'here';
  } catch (err) {
    visits.set(kid.id, { sign, status: 'failed', at: Date.now() });
    console.warn('Kid Quest visit art not fetched', err?.code || err?.message || err);
    return 'failed';
  }
}

/**
 * A parent removes a kid's living picture of a page at revision rev: the cloud document is
 * deleted (on a device synced with a family; offline it goes when back), and this device's copy
 * and any wait to send it are dropped. The index change (craftalive.js removeAlive) is the
 * caller's, and tells every other device to drop its copy.
 */
export async function removeArt(kidId, pageId, rev) {
  const m = mod();
  if (cloudCfg && m) m.deleteArt(cloudCfg.familyId, artId(kidId, pageId)).catch((err) => console.warn('Kid Quest art not removed from the cloud yet', err?.code || err?.message || err));
  if (cloudCfg) await editSend((list) => unqueued(list, { kidId, pageId, rev }));
  try { await dropArt(kidId, pageId, rev); } catch (err) { console.warn('Kid Quest art not dropped', err?.message || err); }
  redraw();
}

// ---------- starting ----------

let listening = false;

/** Sync has started (sync-ui.js startCloud): send what waits, follow the index, and again whenever the connection comes back. */
export function startArtSync() {
  if (!cloudCfg) return;
  if (!listening && typeof addEventListener === 'function') {
    listening = true;
    addEventListener('online', () => { sendQueued(); followArt(); });
  }
  sendQueued();
  followArt();
}
