// "Living pictures" on a kid's page in Parents (Kids › a kid): each colored page alive for the kid,
// its living picture as a still frame, its name and the day it came alive, and Remove. Removing
// (after the app's confirm) marks the page not alive in the kid's index (craftalive.js
// removeAlive: a 0, r the removed revision), deletes the cloud document and this device's copy
// (craftsync.js removeArt); every other device drops its copy when the index reaches it. The kid
// can color the page again, and its next picture gets a revision above the removed one.
// Loaded with the coloring pages when a parent opens a kid who has a page alive (app.js).

import { ui, render, save, kidById, confirmModal, today } from './ctx.js';
import { PAGES, pageFor } from './craftpages.js';
import { aliveRev, isAlive, lookFor, removeAlive, sinceLine } from './craftalive.js';
import { loadArt, heldArt } from './craftstore.js';
import { removeArt } from './craftsync.js';
import { livePuppet, pixelCanvas } from './craftshow.js';
import { tilePicture } from './preservestrip.js';
import { setName } from './craftrack.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A kid's living pictures: [{ id, name, rev, day }] in page order. */
export function livingList(kid, pages = PAGES) {
  return pages.filter((p) => isAlive(kid, p.id)).sort((a, b) => a.n - b.n)
    .map((p) => ({ id: p.id, name: p.name, rev: aliveRev(kid, p.id), day: kid.craft.pages[p.id].d || null }));
}

/** The card on a kid's page in Parents ('' when nothing is alive). */
export function livingCard(kid) {
  const list = livingList(kid);
  if (!list.length) return '';
  const row = (p) => `
      <div class="pr lp-row" data-lp="${esc(p.id)}">
        <span class="lp-pic" data-lp-pic="${esc(p.id)}" aria-hidden="true"></span>
        <span class="tx"><b>${esc(p.name)}</b><small>${esc(sinceLine(p.day, today()) || 'Alive')}</small></span>
        <button class="btn ghost small-btn danger-text lp-remove" data-action="living-remove" data-kid="${esc(kid.id)}" data-page="${esc(p.id)}">Remove</button>
      </div>`;
  return `
    <div class="card living-pictures">
      <div class="block">🌿 Living pictures
        ${list.map(row).join('')}
        <small class="muted">${esc(kid.name)}'s colored pages that came to life. Remove takes one away on every device; ${esc(kid.name)} can color the page again and bring it back.</small>
      </div>
    </div>`;
}

const puppets = new Map();
/** Fills each row's still frame from this device's store (a picture not held here shows a pale outline). */
export function mountLiving(root) {
  const kid = kidById(ui.editKidId); if (!kid) return;
  for (const el of root.querySelectorAll('[data-lp-pic]:not([data-done])')) {
    el.dataset.done = '1';
    const id = el.dataset.lpPic;
    const fill = () => {
      const row = heldArt(kid.id, id);
      let live = null;
      if (row && pageFor(id).kind !== 'home') {
        const key = `${kid.id}|${id}|${row.rev}`;
        if (!puppets.has(key)) { try { const t = pageFor(id, row.doc.n); puppets.set(key, livePuppet(lookFor(row.doc, t), t)); } catch { puppets.set(key, null); } }
        live = puppets.get(key);
      }
      const f = tilePicture(kid, id, Boolean(row && (live || pageFor(id).kind === 'home')), live);
      if (f && el.isConnected) el.replaceChildren(pixelCanvas(f.data, f.w, f.h, 48, 2));
    };
    if (heldArt(kid.id, id) !== undefined) fill(); else loadArt(kid.id, id).then(fill);
  }
}

/** The buttons (app.js data-action). */
export const livingActions = {
  'living-remove': (el) => {
    const kid = kidById(el.dataset.kid); const id = el.dataset.page;
    if (!kid || !isAlive(kid, id)) return;
    const name = pageFor(id).name;
    confirmModal({
      title: `Remove ${kid.name}'s ${name}?`,
      text: `It leaves ${setName(pageFor(id))} on every device. ${kid.name} can color the page again and bring it back to life.`,
      yes: 'Remove',
      danger: true,
      onYes: () => {
        const now = kidById(kid.id); if (!now) return;
        const rev = removeAlive(now, id);
        if (!rev) return;
        save();
        render();
        removeArt(now.id, id, rev).then(() => { if (ui.view === 'parent') render(); });
      },
    });
  },
};
