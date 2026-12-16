// The Craft House's guide shelf (the `guides` station, crafthouse.js): how-to guides that teach a
// real skill, on the tablet one step per screen. The shelf lists the guides there are (no "coming
// soon" spaces); a guide opens on its "What you need" card, then one step per screen with a big
// picture, a few words and big Back and Next; the last step has "I did it", which keeps the day
// it was first done in kid.craft.guides[<id>] = { d } and goes back to the shelf with a cheer.
// The pictures come from guidekit.js (one step-picture format; the pixel grid is its first
// generator). The screen stays awake while a guide is open (idlesleep.js: guideOpen).
// Still to come (the next step of the Craft House): the printable sheet, the badges on the
// room's wall, and the parent's "Seen it" (kid.craft.guides[<id>].ok).
// Shared things come from ctx.js; app.js adds guideActions to its actions.

import { ui, esc, kidById, render, save, toast, today } from './ctx.js';
import { pixelBuddyGuide } from './guidekit.js';
import { sounds, confetti } from './fx.js';

// ---------- the guides there are ----------

/** Every guide on the shelf, in order. make(kid): the guide for this kid (guidekit.js shape). */
export const GUIDES = [
  { id: 'pixel-buddy', title: 'Pixel buddy on graph paper', icon: '🟩', blurb: 'Draw your own buddy, one square at a time.', make: pixelBuddyGuide },
];
export const guideInfo = (id) => GUIDES.find((g) => g.id === id) || null;

// ---------- what a kid has done (synced: kid.craft.guides, see mergeSafe in store.js) ----------

/** The day a kid first did a guide, or null. */
export const guideDone = (kid, id) => kid?.craft?.guides?.[id]?.d || null;

/**
 * "I did it": keeps the first day the guide was done. Doing it again changes nothing.
 * Returns whether anything changed (and so needs saving).
 */
export function finishGuide(kid, id, day) {
  if (!kid || !guideInfo(id) || guideDone(kid, id)) return false;
  kid.craft ||= {};
  kid.craft.guides ||= {};
  kid.craft.guides[id] = { ...(kid.craft.guides[id] || {}), d: day };
  return true;
}

/** Whether a guide is open on screen (idlesleep.js keeps the screen awake then). */
export const guideOpen = () => ui?.view === 'guides' && Boolean(ui.guideId);

// ---------- the screens ----------

export function viewGuides() {
  const kid = kidById(ui.kidId);
  if (!kid) { ui.view = 'kid'; ui.guideId = null; return ''; }
  const info = ui.guideId && guideInfo(ui.guideId);
  if (ui.guideId && !info) ui.guideId = null;
  return info ? stepHtml(kid, info) : shelfHtml(kid);
}

function shelfHtml(kid) {
  const done = GUIDES.filter((g) => guideDone(kid, g.id)).length;
  const card = (g) => {
    const d = guideDone(kid, g.id);
    const guide = g.make(kid);
    const finished = guide.steps[guide.steps.length - 1].svg;
    return `<button class="guide-card${d ? ' done' : ''}" data-action="guide-open" data-id="${esc(g.id)}" aria-label="${esc(g.title)}${d ? ', done' : ''}">
      <span class="guide-thumb" aria-hidden="true">${finished}</span>
      <b>${esc(g.icon)} ${esc(g.title)}</b>
      <small>${esc(g.blurb)} ${guide.steps.length - 1} steps.</small>
      ${d ? `<span class="guide-mark${ui.guideJust === g.id ? ' pop' : ''}" title="Done on ${esc(d)}">✔ I did it!</span>` : ''}
    </button>`;
  };
  return `
    <div class="screen guides guide-shelf" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="guides-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>📚 Guide shelf</b><small>${esc(kid.name)}'s how-to guides · ${done} of ${GUIDES.length} done</small></div>
      </header>
      <p class="muted guide-intro">Learn to make a real thing, one step at a time. Tap a guide to start, and do it again whenever you like!</p>
      <div class="guide-grid">${GUIDES.map(card).join('')}</div>
    </div>`;
}

function stepHtml(kid, info) {
  const guide = info.make(kid);
  const last = guide.steps.length - 1;
  const at = Math.max(0, Math.min(last, Number(ui.guideStep) || 0));
  ui.guideStep = at;
  const s = guide.steps[at];
  const next = at < last
    ? `<button class="btn huge gd-next" data-action="guide-step" data-to="${at + 1}">${at === 0 ? 'Start' : 'Next'} →</button>`
    : `<button class="btn huge gd-did" data-action="guide-did" data-id="${esc(info.id)}">🎉 I did it!</button>`;
  return `
    <div class="screen guides guide-step${at === 0 ? ' need' : ''}" style="--kid:${esc(kid.color)}" data-step="${at}" data-last="${last}">
      <header class="gd-head">
        <button class="btn ghost round" data-action="guide-close" aria-label="Back to the guide shelf">✕</button>
        <div class="gd-title"><b>${esc(info.title)}</b><small>${at === 0 ? 'Before you start' : `Step ${at} of ${last}`}</small></div>
        <button class="btn ghost round gd-replay" data-action="guide-replay" aria-label="Show it again">↻</button>
      </header>
      <figure class="gd-pic${at === 0 ? ' card' : ''}">${s.svg}</figure>
      <div class="gd-words"><b>${esc(s.title)}</b><p>${esc(s.words)}</p></div>
      <nav class="gd-nav">
        <button class="btn huge ghost gd-back" data-action="guide-step" data-to="${at - 1}" ${at === 0 ? 'disabled' : ''}>← Back</button>
        <span class="gd-dots" aria-hidden="true">${guide.steps.map((_, i) => `<i class="${i === at ? 'on' : i < at ? 'past' : ''}"></i>`).join('')}</span>
        ${next}
      </nav>
    </div>`;
}

// ---------- what the buttons do ----------

const toShelf = () => { ui.guideId = null; ui.guideStep = 0; render(); window.scrollTo(0, 0); };

export const guideActions = {
  'guides-back': () => { ui.view = 'kid'; ui.guideId = null; ui.guideJust = null; render(); },
  'guide-open': (el) => { ui.guideId = el.dataset.id; ui.guideStep = 0; ui.guideJust = null; sounds.tap(); render(); window.scrollTo(0, 0); },
  'guide-close': () => toShelf(),
  'guide-step': (el) => { ui.guideStep = Number(el.dataset.to) || 0; sounds.tap(); render(); window.scrollTo(0, 0); },
  'guide-replay': () => {
    // the new squares draw themselves again
    const pic = document.querySelector('.guide-step .gd-pic');
    if (pic) { const html = pic.innerHTML; pic.innerHTML = ''; void pic.offsetWidth; pic.innerHTML = html; }
  },
  'guide-did': (el) => {
    const kid = kidById(ui.kidId);
    const id = el.dataset.id;
    const info = guideInfo(id);
    if (!kid || !info) { toShelf(); return; }
    const first = finishGuide(kid, id, today());
    if (first) save();
    sounds.day();
    confetti(80, 1600);
    toast(first ? `You did it! ${info.title} ✔` : `You did it again! ${info.title} ✔`);
    ui.guideJust = id;
    toShelf();
  },
};

/** The guides station in the Craft House: open the shelf. */
export function openGuides() {
  ui.view = 'guides';
  ui.guideId = null;
  ui.guideStep = 0;
  ui.guideJust = null;
  render();
  window.scrollTo(0, 0);
}
