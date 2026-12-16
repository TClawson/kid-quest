// Visits in the nature preserve (craftpreserve.js): under a kid's own Oak Hollow, a button for each
// sibling with at least one Oak Hollow page alive. Visiting waits for today's chores
// (craftrules.js preserveOpen); once open, a tap shows that sibling's Oak Hollow read-only.
//
// Who the siblings are: the other kids on this device (state.kids: a parent's phone, the shared
// screen, a device in no family) and, on a kid's own device, the other kids' buddies
// (family.buddies, cloud.js watchBuddies), whose page index comes as craftPages { <id>: rev }.
// Their pictures this device lacks are fetched from the family's cloud (craftsync.js visitArt)
// while the scene shows, each animal fading in as it arrives.

import { state, family, ui, render, today } from './ctx.js';
import { PAGES } from './craftpages.js';
import { preserveOpen } from './craftrules.js';
import { isAlive } from './craftalive.js';
import { visitArt } from './craftsync.js';
import { sounds } from './fx.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const firstName = (kid) => String(kid?.name || '').trim().split(/\s+/)[0] || 'Your sibling';

/** A buddy (cloud.js watchBuddies) as a kid the preserve can show: id, name, color and its page index { a }. */
export const buddyAsKid = (b) => ({ id: b.id, name: b.name, color: b.color, craft: { pages: Object.fromEntries(Object.entries(b.craftPages || {}).map(([id, a]) => [id, { a: Number(a) || 0 }])) } });

/**
 * The siblings a kid can visit: [{ id, name, color }] for every other kid (kids: this device's,
 * then buddies: the others' from the cloud, each kid once) with at least one Oak Hollow page alive.
 */
export function siblingsOf(meId, kids = [], buddies = [], pages = PAGES) {
  const oak = pages.filter((p) => p.zone === 'oak');
  const seen = new Set([meId]);
  const out = [];
  for (const k of [...(kids || []), ...(buddies || []).map(buddyAsKid)]) {
    if (!k?.id || seen.has(k.id)) continue;
    seen.add(k.id);
    if (oak.some((p) => isAlive(k, p.id))) out.push({ id: k.id, name: k.name, color: k.color });
  }
  return out;
}

/** What a tap on a sibling says while visits wait for today's chores ('' once open). gate: preserveOpen's { open, left, waiting }. */
export function gateLine(gate) {
  if (gate.open) return '';
  if (gate.left) return `Finish today's chores to visit: ${gate.left} to go.`;
  return `Finish today's chores to visit: ${gate.waiting || 0} waiting for a parent to check.`;
}

/** The line under a sibling's Oak Hollow: their pictures on the way, or not able to come. */
export function visitLine(host, status) {
  const who = firstName(host);
  if (status === 'loading') return `${who}'s animals are on their way…`;
  if (status === 'failed') return `${who}'s animals could not come over just now.`;
  return 'Tap an animal to see its card.';
}

/** The kid a visit shows: one on this device, or a buddy from the cloud. */
export function hostOf(id) {
  const kid = state.kids.find((k) => k.id === id);
  if (kid) return kid;
  const b = (family?.buddies || []).find((x) => x.id === id);
  return b ? buddyAsKid(b) : null;
}

/** The row of sibling buttons under a kid's own Oak Hollow ('' when nobody can be visited). */
export function visitRow(me) {
  const list = siblingsOf(me.id, state.kids, family?.buddies);
  if (!list.length) return '';
  const shut = !preserveOpen(state, me, today()).open;
  return `<section class="pv-visits" aria-label="Visit a sibling">
      <p class="pv-visits-t">Visit</p>
      ${list.map((k) => `<button class="btn ghost pv-visit${shut ? ' shut' : ''}" data-action="preserve-visit" data-kid="${esc(k.id)}" style="--sib:${esc(k.color || '#888')}">${shut ? '🔒 ' : ''}${esc(firstName(k))}</button>`).join('')}
    </section>`;
}

/** A visit's state: the sibling shown and how their pictures are doing ('loading', 'here', 'failed', 'none'). */
export const visit = { id: null, status: 'here', n: 0 };

/** Leaves any visit (the back door opened again, or back to the Craft House). */
export function endVisit() { visit.id = null; visit.status = 'here'; visit.n += 1; }

/**
 * A sibling's button tapped: before today's chores the line says so (say(line)); after, their Oak
 * Hollow shows and the pictures this device lacks are fetched, the screen drawn again as each comes.
 */
export function startVisit(me, id, say) {
  sounds.tap();
  const line = gateLine(preserveOpen(state, me, today()));
  if (line) { say(line); return; }
  const host = hostOf(id); if (!host) return;
  visit.id = id; visit.status = 'loading'; visit.n += 1;
  const n = visit.n;
  const redraw = () => { if (visit.n === n && ui.view === 'preserve') render(); };
  render();
  globalThis.scrollTo?.(0, 0);
  visitArt(host, redraw).then((status) => {
    if (visit.n !== n) return;
    visit.status = status;
    redraw();
  });
}
