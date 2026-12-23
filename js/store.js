// Storage layer. Everything the app saves goes through here, so the place it is
// saved (local storage today, the family cloud later) can change without
// touching the game code.
//
// The state is still one object in memory. For saving it is also viewed as a
// set of small documents (see splitState), which is the shape the cloud will
// use: one family doc, one doc per kid, one doc per kid per day. save() reports
// which of those documents changed, so a cloud backend only writes those.

import { emptyState } from './logic.js';
import { defaultBuddy, speciesFromEmoji, moveWornToBuddy } from './items.js';

export const STORAGE_KEY = 'kidquest.v1';

// Settings that belong to one device (or one Android user), not the family.
// questView ('map', 'list' or 'village') is no longer read: the kid's screen is always the village.
// Older saves still carry it, so it stays here to keep it on this device and out of the family's
// cloud copy, as before.
export const DEVICE_SETTINGS = ['sound', 'music', 'questView'];

// Bring saved data from any older version up to the current shape.
// Careful: what migrate changes is never written back to the family's cloud
// copy (saves only send what changed after loading). So a migration must only
// fill in missing fields with defaults. Moving data from one field to another
// (like moveWornToBuddy) can lose it: a later save writes the field it moved
// out of, but not the one it moved into. For a move, write a one-time repair
// that runs after loading and then saves, like repairAllowanceStart.
export function migrate(s) {
  const base = emptyState();
  const kids = (s.kids || []).map((k) => {
    const kid = {
      ...k,
      buddy: k.buddy || defaultBuddy(speciesFromEmoji(k.avatar)),
      seenUnlocks: k.seenUnlocks || [],
    };
    moveWornToBuddy(kid);
    return kid;
  });
  return { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) }, log: s.log || {}, kids, celebrations: s.celebrations || {} };
}

export const dayDocId = (date, kidId) => `${date}_${kidId}`;

// JSON with object keys sorted, so two copies of the same data compare equal
// whatever order their keys came back in.
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}

// state -> { family, device, kids: {kidId: doc}, days: {date_kidId: doc} }
// The documents are copies, so later changes to the state don't reach them.
export function splitState(live) {
  const state = structuredClone(live);
  const familySettings = {};
  const device = {};
  for (const [k, v] of Object.entries(state.settings || {})) {
    if (DEVICE_SETTINGS.includes(k)) device[k] = v;
    else familySettings[k] = v;
  }
  const kids = {};
  state.kids.forEach((kid, order) => {
    const doc = { ...kid, order };
    const celebration = state.celebrations?.[kid.id];
    if (celebration !== undefined) doc.celebration = celebration;
    kids[kid.id] = doc;
  });
  const days = {};
  for (const [date, byKid] of Object.entries(state.log || {})) {
    for (const [kidId, entry] of Object.entries(byKid || {})) {
      days[dayDocId(date, kidId)] = { date, kidId, entry };
    }
  }
  return { family: { version: state.version, settings: familySettings }, device, kids, days };
}

// The reverse of splitState.
export function joinState({ family = {}, device = {}, kids = {}, days = {} }) {
  const celebrations = {};
  const kidList = Object.values(kids)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(({ order, celebration, ...kid }) => {
      if (celebration !== undefined) celebrations[kid.id] = celebration;
      return kid;
    });
  const log = {};
  for (const { date, kidId, entry } of Object.values(days)) {
    (log[date] ||= {})[kidId] = entry;
  }
  return migrate({
    ...(family.version !== undefined ? { version: family.version } : {}),
    settings: { ...(family.settings || {}), ...device },
    kids: kidList,
    log,
    celebrations,
  });
}

// Which documents differ between two splitState results. Paths look like
// 'family', 'device', 'kids/<kidId>', 'days/<date>_<kidId>'.
export function diffDocs(before, after) {
  const flat = (parts) => {
    const out = new Map();
    if (!parts) return out;
    out.set('family', JSON.stringify(parts.family));
    out.set('device', JSON.stringify(parts.device));
    for (const [id, doc] of Object.entries(parts.kids)) out.set(`kids/${id}`, JSON.stringify(doc));
    for (const [id, doc] of Object.entries(parts.days)) out.set(`days/${id}`, JSON.stringify(doc));
    return out;
  };
  const a = flat(before);
  const b = flat(after);
  const changed = [...b.keys()].filter((k) => a.get(k) !== b.get(k));
  const removed = [...a.keys()].filter((k) => !b.has(k));
  return { changed, removed };
}

// The device's own copy is packed before it goes into local storage, which
// Chrome caps at about 5 MB. Most of a day's size is its `scheduled` list: a
// copy of every task as it was that day, nearly always the same as the day
// before. So the packed copy keeps each different task once, in `taskTable`,
// and each day lists numbers into it. Unpacking gives back exactly the same
// state, so nothing about streaks, treasure or history changes. The cloud
// always gets the plain shape, and unpack reads copies saved before packing.
export function packLog(state) {
  const table = new Map();
  const log = {};
  for (const [date, byKid] of Object.entries(state.log || {})) {
    log[date] = {};
    for (const [kidId, entry] of Object.entries(byKid)) {
      if (!entry || !Array.isArray(entry.scheduled)) { log[date][kidId] = entry; continue; }
      const scheduled = entry.scheduled.map((task) => {
        const text = JSON.stringify(task);
        if (!table.has(text)) table.set(text, table.size);
        return table.get(text);
      });
      log[date][kidId] = { ...entry, scheduled };
    }
  }
  return { ...state, log, taskTable: [...table.keys()] };
}

export function unpackLog(saved) {
  if (!saved || !Array.isArray(saved.taskTable)) return saved;
  const { taskTable, ...state } = saved;
  const log = {};
  for (const [date, byKid] of Object.entries(state.log || {})) {
    log[date] = {};
    for (const [kidId, entry] of Object.entries(byKid)) {
      log[date][kidId] = entry && Array.isArray(entry.scheduled)
        // a fresh object for every day, so changing one day never changes another
        ? { ...entry, scheduled: entry.scheduled.map((i) => (typeof i === 'number' ? JSON.parse(taskTable[i]) : i)) }
        : entry;
    }
  }
  return { ...state, log };
}

// Keeps the whole state as one JSON string, like every version so far.
export function localBackend(storage = globalThis.localStorage, key = STORAGE_KEY) {
  return {
    read: () => storage.getItem(key),
    write: (text) => storage.setItem(key, text),
  };
}

// One document of a splitState result, by its diffDocs path.
export function docAt(parts, path) {
  if (path === 'family' || path === 'device') return parts[path];
  const [kind, id] = path.split('/');
  return parts[kind]?.[id];
}

export const DELETE = Symbol('delete');

// Field-level changes between two versions of one document, as [path, value]
// pairs (value DELETE for a removed field). Maps are compared `depth` levels
// down, so a task ticked on one device and another approved on a second device
// touch different fields of the same day. Arrays and deeper values go whole.
export function diffFields(before, after, depth = 3, prefix = []) {
  const out = [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  for (const k of keys) {
    const a = before?.[k];
    const b = after?.[k];
    const path = [...prefix, k];
    if (b === undefined) {
      if (a !== undefined) out.push([path, DELETE]);
    } else if (JSON.stringify(a) !== JSON.stringify(b)) {
      if (depth > 1 && isMap(a) && isMap(b)) out.push(...diffFields(a, b, depth - 1, path));
      else out.push([path, b]);
    }
  }
  return out;
}

// Field changes from diffFields as one nested object, so they can be written
// with a merging set (which also works when the document doesn't exist yet).
// Removed fields keep the DELETE marker for the caller to turn into a delete.
export function nestFields(fields) {
  const out = {};
  for (const [path, value] of fields) {
    let at = out;
    path.slice(0, -1).forEach((k) => { at = (at[k] ||= {}); });
    at[path[path.length - 1]] = value;
  }
  return out;
}

// What to write to the cloud for one save, without touching Firebase (so it can
// be tested): one step per changed document, in order.
//   { path, op: 'merge', data }    a new document here: merge into whatever the
//                                  server has (another device may have made it)
//   { path, op: 'patch', fields }  a document this device is still creating:
//                                  set just these fields (works before it exists)
//   { path, op: 'update', fields } change just these fields
//   { path, op: 'delete' }
// fields are diffFields pairs. creating holds the paths still being created.
// 'device' never leaves this device, and the family document is never deleted.
// Purchases and what they cost are sent as "add these" and "change by this
// much", never as the whole list or total. A device that starts on an old copy
// of a kid (a phone not opened for days shows its saved copy until the server
// answers) could otherwise write that old list back and wipe out everything
// bought since: a kid lost a map they had bought this way (2026-11-10).
// ADD_TO: [items], only when the list only grew; INCREASE: the change in a count.
export class AddTo { constructor(items) { this.items = items; } }
export class Increase { constructor(by) { this.by = by; } }
const KID_LISTS = new Set(['owned', 'grants', 'seenUnlocks']);
// print tickets earned from villager photo requests, and used (photoreq.js, prints.js): counts that only grow
const KID_COUNTS = new Set(['spent', 'gemsSpent', 'printTickets', 'ticketsUsed']);
// December (xmas.js): the ornaments found and the maps whose photo gave one only grow; tinsel is a count
const XMAS_LISTS = new Set(['found', 'photo']);
const isList = (p) => (p.length === 1 && KID_LISTS.has(p[0])) || (p.length === 2 && p[0] === 'buddyOwned') || (p.length === 2 && p[0] === 'xmas' && XMAS_LISTS.has(p[1]));
// the workshop's jars (craftmats.js): every material that went in (craft.got.<id>) and every one
// that left (craft.used.<id>) only grow, so two devices filling one jar at once both count; so do the
// bench's tries toward a thing (craft.tries.<id>, craftrecipes.js) and the starter bag's draws (craft.sbag.<id>)
// and the figures' battle records (battlerules.js RECORDS: games, wins, hits, times beamed home)
const CRAFT_COUNTS = new Set(['got', 'used', 'tries', 'sbag', 'fgames', 'fwins', 'fhits', 'fhome']);
const isCount = (p) => (p.length === 1 && KID_COUNTS.has(p[0])) || (p.length === 2 && p[0] === 'xmas' && p[1] === 'tinsel')
  || (p.length === 3 && p[0] === 'craft' && CRAFT_COUNTS.has(p[1]));

// December maps a kid gets for the first time are sent a field at a time, so another device's
// present or ornament written meanwhile is kept (xmas.js, xmasgifts.js); so is a kid's first
// linked chore token (stationrules.js)
const SPREAD = new Set(['xmas', 'xmasGifts', 'tokens']);
// The Craft House (kid.craft): its maps hold one entry per id (craft.guides['pixel-buddy'], and
// later pages, orders, made...), so each entry is sent as its own field, craft.<map>.<id>, even
// when craft or the map is new on this device. Then a guide done on one device and another done,
// or a page found, on a second device both stay, whichever is sent first (craftguides.js).
const DEEP = { craft: 3 };
const isMap = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// An empty map above the entries (a craft or a craft.guides with nothing in it yet) sends nothing at all:
// sent as a field it would replace that whole map in the cloud, and so wipe another device's entries.
const deep = (p, v, depth) => (p.length < depth && isMap(v)
  ? Object.entries(v).flatMap(([k, x]) => deep([...p, k], x, depth))
  : [[p, v]]);
const spread = (fields) => fields.flatMap(([p, v]) => {
  if (DEEP[p[0]]) return deep(p, v, DEEP[p[0]]);
  return p.length === 1 && SPREAD.has(p[0]) && isMap(v) ? Object.entries(v).map(([k, x]) => [[p[0], k], x]) : [[p, v]];
});

/** Kid document fields from diffFields, with purchase lists and spending made safe to merge (see AddTo). */
export function mergeSafe(fields, was) {
  return spread(fields).map(([p, v]) => {
    const old = p.reduce((o, k) => (o == null ? undefined : o[k]), was);
    if (isList(p) && Array.isArray(v) && (old === undefined || Array.isArray(old))) {
      const had = new Set((old || []).map((x) => JSON.stringify(x)));
      const now = new Set(v.map((x) => JSON.stringify(x)));
      // only additions: send just those; anything taken away sends the whole list as before
      if ([...had].every((x) => now.has(x))) return [p, new AddTo(v.filter((x) => !had.has(JSON.stringify(x))))];
    }
    if (isCount(p) && typeof v === 'number' && typeof old === 'number') return [p, new Increase(v - old)];
    return [p, v];
  });
}

export function planWrites(changes, before, after, creating = new Set()) {
  const plan = [];
  const json = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  for (const path of changes.changed) {
    if (path === 'device') continue;
    const was = before ? docAt(before, path) : undefined;
    const now = json(docAt(after, path));
    if (was === undefined) {
      plan.push({ path, op: 'merge', data: now });
      continue;
    }
    let fields = diffFields(json(was), now);
    if (!fields.length) continue;
    if (path.startsWith('kids/')) fields = mergeSafe(fields, json(was));
    if (!fields.length) continue;
    plan.push({ path, op: creating.has(path) && path !== 'family' ? 'patch' : 'update', fields });
  }
  for (const path of changes.removed) {
    if (path !== 'device' && path !== 'family') plan.push({ path, op: 'delete' });
  }
  return plan;
}

// onSave(changes, before, after) runs after each successful save with the
// changed document paths and the splitState views before and after, so a
// cloud backend can write just those.
export function createStore(backend = localBackend(), { onSave } = {}) {
  let lastDocs = null;
  return {
    // Never throws: unreadable data starts a fresh state, as before.
    load() {
      let state;
      try {
        const raw = backend.read();
        state = raw ? migrate(unpackLog(JSON.parse(raw))) : emptyState();
      } catch {
        state = emptyState();
      }
      lastDocs = splitState(state);
      return state;
    },
    // Returns which documents changed since the last load, save or replace.
    // Without onSave (a device on its own), throws if the backend cannot save
    // (for example, storage is full). With onSave (a family device), the
    // changes still go to onSave, so a full device keeps syncing; the result
    // then says local: false instead of throwing.
    save(state) {
      let failed = null;
      try {
        backend.write(JSON.stringify(packLog(state)));
      } catch (e) {
        if (!onSave) throw e;
        failed = e;
      }
      const docs = splitState(state);
      const before = lastDocs;
      const changes = diffDocs(before, docs);
      lastDocs = docs;
      if (onSave && (changes.changed.length || changes.removed.length)) onSave(changes, before, docs);
      return failed ? { ...changes, local: false } : changes;
    },
    // Takes a state that came from elsewhere (another device): keeps it locally
    // without reporting it as a change to send back.
    replace(state) {
      try { backend.write(JSON.stringify(packLog(state))); } catch { /* the cloud still has it */ }
      lastDocs = splitState(state);
    },
  };
}
