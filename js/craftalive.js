// The rules of a colored page that came to life, shared by the come-alive camera (craftlens.js)
// and the page rack (craftrack.js). Pure logic, no DOM.
//
// What is kept: artDoc(scan), pagescan.js pack() of the scan (the kid's real coloring, the name
// tag and the snack) with each part's main color added as `b`, so both looks can be made from it
// (lookFor, which honours CRAFT_LOOK in craftrules.js), and the number `n` of the printed page it
// was scanned from: a page drawn again keeps its id, so a picture is cut by the drawing it was
// colored on (craftpages.js pageFor(id, doc.n); a doc with no n is of the page as it is now). It goes in the device store
// (craftstore.js) under a revision, and only once that worked does the kid's page entry say so:
// kid.craft.pages[<id>] = { ...entry, f: entry.f || day, a: revision, d: the day it came alive }.
// A page alive for a kid (a > 0) asks before a new picture replaces the old one. A parent can
// remove a living picture (removeAlive): a: 0 and r: the removed revision.

import { pack, unpack } from './pagescan.js';
import { partMasks, PAPER } from './craftpage.js';
import { CRAFT_LOOK } from './craftrules.js';
import { addDays, dayOfWeek } from './logic.js';

// ---------- the kept picture and its look ----------

/** What is kept of a good scan: pack(scan), n: the printed page's number, and b: each part's main color (look B). */
export function artDoc(scan) {
  return { ...pack(scan), n: scan.n, b: { ...(scan.lookB?.colors || {}) } };
}

/**
 * The picture a kept doc brings to life for page t (the version it was scanned from:
 * craftpages.js pageFor(id, doc.n)), as a look for a puppet (craftshow.js livePuppet):
 * { w, h, pal, px }. look 'A' (CRAFT_LOOK unless told) is the kid's real coloring; 'B' fills
 * each part with its main color, and falls back on A when the doc has no part colors.
 */
export function lookFor(doc, t, look = CRAFT_LOOK) {
  const a = unpack(doc);
  const real = { w: a.w, h: a.h, pal: a.pal, px: a.px };
  if (look !== 'B' || !doc.b || !Object.keys(doc.b).length) return real;
  const m = partMasks(t);
  if (m.w !== a.w || m.h !== a.h) return real;
  const main = t.parts.map((p) => (/^#[0-9a-f]{6}$/i.test(doc.b[p.id] || '') ? doc.b[p.id] : PAPER));
  const pal = [...new Set(main)];
  const px = new Uint8Array(a.w * a.h);
  for (let j = 0; j < px.length; j += 1) if (m.owner[j]) px[j] = pal.indexOf(main[m.owner[j] - 1]) + 1;
  return { w: a.w, h: a.h, pal, px };
}

/** A kept doc's name tag ({ w, h, bits } or null) and snack ({ w, h, pal, px } or null). */
export function extrasOf(doc) {
  const a = unpack(doc);
  return { name: a.name, snack: a.snack };
}

// ---------- keeping and swapping ----------

/** The revision of a kid's living picture of a page: 0 when it is not alive. */
export const aliveRev = (kid, id) => Number(kid?.craft?.pages?.[id]?.a) || 0;

/** Is this page alive for this kid (on any device)? A new picture then asks to swap. */
export const isAlive = (kid, id) => aliveRev(kid, id) > 0;

/** The last revision a page had: its living picture's (a), or the removed one's (r) once a parent took it away. */
export const lastRev = (kid, id) => Math.max(aliveRev(kid, id), Number(kid?.craft?.pages?.[id]?.r) || 0);

/**
 * The revision a new picture is kept under: one past the page's last (lastRev), and past any
 * picture this device holds for it (held: { rev } or null), so a newer kept picture is never lost
 * and one kept after a removal is newer than the removed one.
 */
export const nextRev = (kid, id, held = null) => Math.max(lastRev(kid, id), Number(held?.rev) || 0) + 1;

/** The picture is stored: the page's entry says it is alive, from `day`. Returns the entry. */
export function markAlive(kid, id, rev, day) {
  kid.craft ||= {};
  kid.craft.pages ||= {};
  const e = kid.craft.pages[id] || {};
  kid.craft.pages[id] = { ...e, f: e.f || day, a: rev, d: day };
  return kid.craft.pages[id];
}

/**
 * A parent removed the page's living picture: the entry says it is not alive (a: 0) and keeps the
 * removed revision as r, so every device drops that picture and the next one kept is newer. The
 * entry is written whole (store.js compares a kid's fields 3 levels deep). Returns the removed
 * revision, 0 when the page was not alive.
 */
export function removeAlive(kid, id) {
  const rev = aliveRev(kid, id);
  if (!rev) return 0;
  const e = { ...kid.craft.pages[id], a: 0, r: rev };
  delete e.d;
  kid.craft.pages[id] = e;
  return rev;
}

/**
 * "Keep it" (and "Swap"): stores the picture first with save(kidId, pageId, rev, doc) (craftstore.js
 * saveArt), and only when that answered 'kept' marks the page alive. kidOf() gives the kid, read
 * again once the store has answered (the app's state may have been replaced meanwhile). Returns
 * the revision, or 0 when it could not be kept (the kid's data is then unchanged).
 */
export async function keepArt(kidOf, id, doc, day, held, save) {
  const kid = kidOf();
  if (!kid || !id || !doc) return 0;
  const rev = nextRev(kid, id, held);
  let answer;
  try { answer = await save(kid.id, id, rev, doc); } catch { return 0; }
  const now = kidOf();
  if (answer !== 'kept' || !now) return 0;
  markAlive(now, id, rev, day);
  return rev;
}

// ---------- words ----------

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const firstName = (kid) => String(kid?.name || '').trim().split(/\s+/)[0];

/** The reveal's title: "Ava's red fox is alive!", or for a home "Ava's fox den is here!". */
export function aliveTitle(kid, t) {
  const who = firstName(kid);
  const what = String(t.name || '').toLowerCase();
  return `${who ? `${who}'s ` : 'Your '}${what} ${t.kind === 'home' ? 'is here!' : 'is alive!'}`;
}

/** "Alive since Tuesday" (within the last week), "Alive since today", or "Alive since Dec 3". */
export function sinceLine(day, today) {
  if (!day) return '';
  if (day >= today) return 'Alive since today';
  if (day > addDays(today, -7)) return `Alive since ${WEEKDAY[dayOfWeek(day)]}`;
  const [, m, d] = day.split('-').map(Number);
  return `Alive since ${MONTH[m - 1]} ${d}`;
}
