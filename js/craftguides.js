// The Craft House's guide shelf (the `guides` station, crafthouse.js): how-to guides that teach a
// real skill, on the tablet one step per screen. The shelf lists the guides there are (no "coming
// soon" spaces); a guide opens on its "What you need" card, then one step per screen with a big
// picture, a few words and big Back and Next; the last step has "I did it", which keeps the day
// it was first done in kid.craft.guides[<id>] = { d } and goes back to the shelf with a cheer.
// The pictures come from guidekit.js (one step-picture format; the pixel grid is its first
// generator) and, for knots, from ropekit.js (the knots themselves are in knots.js). The screen
// stays awake while a guide is open (idlesleep.js: guideOpen).
// Each guide prints on one upright Letter page (a panel per step, in reading order; more steps
// make smaller panels, never a second page), plus any extra pages of its own (the pixel buddy's
// practice grid), from an in-app print view over the app on its own named page (craftguide, in
// css/craft.css). A finished guide is a stitched badge on the Craft House's wall (craftart.js
// paintBadges); a parent's "Seen it" on the parent's Today (kid.craft.guides[<id>].ok) turns its
// stitching gold. "Seen it" is optional: it never counts as something waiting.
// Shared things come from ctx.js; app.js adds guideActions to its actions.
//
// Adding a guide is one entry in GUIDES: { id, title, icon, blurb, need, make(kid) -> a guide
// (guidekit.js shape), pages?(kid, guide) -> extra print pages (inner HTML, one per page),
// badge: { cloth, pic: five rows of five, pal: { letter: color } }, did?: the last step's button
// instead of "I did it!" (the games say "We played it!"), cheer?: [first time, again] for the
// toast when it is done, battle?: the card also opens the game's battle screen (battle.js), show?(kid): whether this kid sees it
// (the figures' painting guides, paintguides.js, show once the kid has made that figure; they sit
// on the shelf under their own heading) }.

import { ui, kidById, render, save, toast, today } from './ctx.js';
import { pixelBuddyGuide, blankGridSvg, sketchGuide } from './guidekit.js';
import { SKETCH_FOX } from './sketchfox.js';
import { stopperKnotsGuide, squareKnotGuide, bowlineGuide } from './knots.js';
import { starboardGuide, skirmishGuide, starboardPages, skirmishPages } from './tablegames.js';
import { paintGuideEntries } from './paintguides.js';
import { sounds, confetti } from './fx.js';

// its own, so the printed pages and the parent's card can be made (and tested) without the app
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- the guides there are ----------

/** The pixel buddy's second printed page: its empty numbered grid, big, and the color key. */
function pixelPractice(kid, guide) {
  const { w, h } = guide.size;
  const key = guide.key.map((k, i) => `<li><b class="gp-n">${i + 1}</b><i class="gp-sw" style="background:${esc(k.fill)}"></i><span><b>${esc(k.name)}</b>${k.outline ? ' · the outline' : ''}</span><small>${k.count} squares</small></li>`).join('');
  return [`
    <header class="gp-top"><span class="gp-icon" aria-hidden="true">${esc(guide.icon)}</span><div><h1>Your turn: your pixel ${esc(guide.name)}</h1><p>${w} squares across, ${h} down. Color it in the order of the key, one color at a time.</p></div></header>
    <div class="gp-blank">${blankGridSvg(w, h)}</div>
    <ol class="gp-key">${key}</ol>`];
}

/** Every guide on the shelf, in order (see the top of this file for an entry's shape). */
export const GUIDES = [
  {
    id: 'pixel-buddy', title: 'Pixel buddy on graph paper', icon: '🟩',
    blurb: 'Draw your own buddy, one square at a time.',
    need: 'Graph paper, a pencil and crayons',
    make: pixelBuddyGuide,
    pages: pixelPractice,
    // a little fox face on teal felt
    badge: { cloth: '#2b8a7e', pic: ['O...O', 'OOOOO', 'OKOKO', 'OOWOO', '.WWW.'], pal: { O: '#f08a3c', K: '#2a1838', W: '#fff8e7' } },
  },
  {
    id: 'sketch-fox', title: SKETCH_FOX.name, icon: '✏️',
    blurb: SKETCH_FOX.blurb,
    need: 'Plain paper, a pencil, an eraser and a black pen',
    make: () => sketchGuide(SKETCH_FOX, { name: 'fox' }),
    // a yellow pencil on blue felt
    badge: { cloth: '#3f5fa8', pic: ['...YR', '..YY.', '.YY..', 'WY...', 'KW...'], pal: { Y: '#fcc419', R: '#ff8fa3', W: '#f3d9b1', K: '#2a1838' } },
  },
  {
    id: 'stopper-knots', title: 'Overhand and figure-eight', icon: '🪢',
    blurb: 'Tie two stopper knots that keep a rope from slipping through.',
    need: 'A piece of rope or thick cord, about as long as your arm',
    make: stopperKnotsGuide,
    // a rope tied in an 8, its end whipped red, on dark red felt
    badge: { cloth: '#8a3340', pic: ['YYYY.', '.Y.Y.', '.YYY.', '.Y.Y.', '.YYYR'], pal: { Y: '#f2c56b', R: '#ff6b6b' } },
  },
  {
    id: 'square-knot', title: 'Square knot', icon: '🪢',
    blurb: 'Join two ropes with a flat knot: right over left, then left over right.',
    need: 'Two ropes or thick cords, best in two colors',
    make: squareKnotGuide,
    // a yellow hook and a green hook caught in each other, on purple felt
    badge: { cloth: '#5b3f8a', pic: ['YYYY.', '...Y.', 'YGYGG', '.G...', '.GGGG'], pal: { Y: '#f2c56b', G: '#93d3a2' } },
  },
  {
    id: 'bowline', title: 'Bowline', icon: '🪢',
    blurb: 'Tie a loop that will not slip: the rabbit, the hole and the tree.',
    need: 'A piece of rope or thick cord, about as long as both your arms',
    make: bowlineGuide,
    // the long part, a loop, and the red end inside the loop, on green felt
    badge: { cloth: '#2f6b4f', pic: ['Y....', '.YYY.', '.YR.Y', '.Y..Y', '..YY.'], pal: { Y: '#f2c56b', R: '#ff6b6b' } },
  },
  // the two tabletop games for the printed figures (tablegames.js): the rules one step per screen,
  // and printed rules, cards and paper pieces for a test game. Their names are working names.
  {
    id: 'starboard', title: 'Starboard', icon: '♟️',
    blurb: 'A quick battle for two squads on a chess board, with ray guns. Starboard is only a working name: think of a better one!',
    need: 'A chess or checkers board, two squads (figures or the paper pieces) and two books',
    make: starboardGuide,
    battle: true,
    pages: starboardPages,
    did: 'We played it!',
    // a gold star on a checkered board, on navy felt
    badge: { cloth: '#2b4a7a', pic: ['WKWKW', 'KWYWK', 'WYYYW', 'KWYWK', 'WKWKW'], pal: { W: '#f2e2c4', K: '#8a5a33', Y: '#fcc419' } },
  },
  {
    id: 'portal-skirmish', title: 'Portal Skirmish', icon: '🌀',
    blurb: 'A tabletop battle for your squads, on a map of hexagons that is new every game. Portal Skirmish is only a working name: think of a better one!',
    need: 'Figures you made (paper ones until they are printed), the seven printed map tiles, some dice and a piece of string',
    make: skirmishGuide,
    battle: true,
    pages: skirmishPages,
    did: 'We played it!',
    // a glowing portal with a Spark in it, on night-blue felt
    badge: { cloth: '#24324f', pic: ['.PPP.', 'P.Y.P', 'PYYYP', 'P.Y.P', '.PPP.'], pal: { P: '#b197fc', Y: '#ffd43b' } },
  },
  // a painting guide for each printed figure, shown once the kid has made it (paintguides.js)
  ...paintGuideEntries(),
];
export const guideInfo = (id) => GUIDES.find((g) => g.id === id) || null;

/** The guides a kid sees on the shelf, in order (a guide with show() only when it says so). */
export const shelfGuides = (kid) => GUIDES.filter((g) => !g.show || g.show(kid));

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

// ---------- the badges on the wall, and a parent's "Seen it" ----------

/** How many badges the Craft House's wall holds (craftart.js badgeSpots). */
export const MAX_BADGES = 12;

/**
 * A kid's badges for the wall, in the order the guides were first done (then shelf order):
 * [{ id, ok, cloth, pic, pal }], at most MAX_BADGES. ok: a parent has seen it (gold stitching).
 */
export function guideBadges(kid) {
  return GUIDES.map((g, i) => ({ g, i, e: kid?.craft?.guides?.[g.id] }))
    .filter((x) => x.e?.d)
    .sort((a, b) => String(a.e.d).localeCompare(String(b.e.d)) || a.i - b.i)
    .slice(0, MAX_BADGES)
    .map(({ g, e }) => ({ id: g.id, ok: Boolean(e.ok), ...g.badge }));
}

/** Every finished guide no parent has seen yet: [{ kid, info, d }], kid by kid, oldest first. */
export function guidesToSee(kids) {
  const out = [];
  for (const kid of kids || []) {
    for (const info of GUIDES) {
      const e = kid?.craft?.guides?.[info.id];
      if (e?.d && !e.ok) out.push({ kid, info, d: e.d });
    }
  }
  return out.sort((a, b) => (a.kid === b.kid ? String(a.d).localeCompare(String(b.d)) : 0));
}

/** A parent's "Seen it": keeps the day on the guide's entry. Returns whether anything changed. */
export function seeGuide(kid, id, day) {
  const e = kid?.craft?.guides?.[id];
  if (!e?.d || e.ok || !guideInfo(id)) return false;
  kid.craft.guides[id] = { ...e, ok: day };
  return true;
}

/**
 * The parent's Today: a small "Craft House" card with each finished guide no parent has seen,
 * and its "Seen it". Nothing at all when there is nothing to see. It is only a nice thing to do,
 * so it adds to no count of what is waiting. dayName(day): "Today", "Yesterday", "Mon, Dec 14".
 */
export function seenCardHtml(kids, dayName = (d) => d) {
  const list = guidesToSee(kids);
  if (!list.length) return '';
  return `<section class="card craft-seen">
      <h2>🎨 Craft House</h2>
      <p class="muted small">Guides finished on the guide shelf. “Seen it” turns the badge's stitching gold on the Craft House wall. Only if you like: nothing waits for it.</p>
      ${list.map(({ kid, info, d }) => `
        <div class="list-row cs-row" data-kid="${esc(kid.id)}" data-id="${esc(info.id)}">
          <span class="cs-ic" aria-hidden="true">${esc(info.icon)}</span>
          <div class="grow"><b>${esc(kid.name)}: ${esc(info.title)}</b><small class="muted">Done ${esc(String(dayName(d)).replace(/^(Today|Yesterday)$/, (m) => m.toLowerCase()))}</small></div>
          <button class="btn ghost" data-action="guide-seen" data-kid="${esc(kid.id)}" data-id="${esc(info.id)}" aria-label="Seen ${esc(kid.name)}'s ${esc(info.title)}">👀 Seen it</button>
        </div>`).join('')}
    </section>`;
}

// ---------- the printed guide ----------

/** How the panels share the one printed page: two columns up to eight, then three, then four. */
export function panelGrid(n) {
  const cols = n <= 8 ? 2 : n <= 12 ? 3 : 4;
  return { cols, rows: Math.ceil(n / cols) };
}

/**
 * The printed guide's pages, each a <section class="gp-page">: first the guide on one page (its
 * name at the top, then a numbered panel per step with its picture and its words; the "What you
 * need" card first, unnumbered), then the guide's own extra pages (info.pages).
 */
export function printPagesHtml(kid, info) {
  const guide = info.make(kid);
  const { cols, rows } = panelGrid(guide.steps.length);
  const panel = (s, i) => `<li class="gp-panel${i === 0 ? ' gp-needs' : ''}">
      <div class="gp-pic">${s.svg}</div>
      <p class="gp-words">${i ? `<b class="gp-n">${i}</b>` : '<b class="gp-n gp-n0">✎</b>'}<span><b>${esc(/[.!?:]$/.test(s.title) ? s.title : `${s.title}.`)}</b> ${esc(s.words)}</span></p>
    </li>`;
  const first = `<section class="gp-page gp-steps" data-guide="${esc(info.id)}" style="--cols:${cols};--rows:${rows}">
      <header class="gp-top"><span class="gp-icon" aria-hidden="true">${esc(info.icon)}</span><div><h1>${esc(info.title)}</h1><p>${esc(info.blurb)} You need: ${esc(info.need || 'paper and a pencil')}.</p></div></header>
      <ol class="gp-grid">${guide.steps.map(panel).join('')}</ol>
      <footer class="gp-foot"><span>${esc(kid?.name || '')}${kid?.name ? "'s guide · " : ''}Kid Quest Craft House</span><span>${guide.steps.length - 1} steps</span></footer>
    </section>`;
  const extra = (info.pages?.(kid, guide) || []).map((html, i) => `<section class="gp-page gp-extra" data-extra="${i + 1}">${html}</section>`);
  return [first, ...extra];
}

// The print view sits over the whole app (like the camera test's and the songbook's), since the
// installed app has no browser bar: Back, Print (the tablet's print screen) and the pages, zoomed
// to fit. Android's back gesture closes it. Nothing opens in a new window or tab.
let printEl = null;
const win = globalThis.window;

function openPrint(kid, info) {
  printEl ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'gp-print', hidden: true }));
  const already = !printEl.hidden && history.state?.kqGuide === 'print';
  const pages = printPagesHtml(kid, info);
  printEl.innerHTML = `<div class="gp-bar">
      <button class="btn ghost" data-action="guide-print-close">◂ Back</button>
      <b class="gp-title">🖨️ ${esc(info.title)}</b>
      <span class="gp-sp"></span>
      <button class="btn" data-action="guide-print-go">🖨️ Print</button>
    </div>
    <p class="gp-note">${pages.length === 1 ? 'One page' : `${pages.length} pages`} on Letter paper, upright. Color or black and white both work.</p>
    <div class="gp-pages">${pages.join('')}</div>`;
  printEl.hidden = false;
  printEl.scrollTop = 0;
  document.documentElement.classList.add('gp-print-open');
  fitPrint();
  if (!already) history.pushState({ ...(history.state || {}), kqGuide: 'print' }, '');
}
function hidePrint() {
  if (!printEl || printEl.hidden) return;
  printEl.hidden = true; printEl.innerHTML = '';
  document.documentElement.classList.remove('gp-print-open');
}
function closePrint() {
  const back = history.state?.kqGuide === 'print';
  hidePrint();
  if (back) history.back();
}
/** The 8.5-inch pages zoomed to fit the screen; printing uses their real size. */
function fitPrint() {
  if (!printEl || printEl.hidden) return;
  printEl.style.setProperty('--k', Math.min(1, (win.innerWidth - 24) / (8.5 * 96)).toFixed(3));
}
win?.addEventListener('popstate', () => hidePrint());
win?.addEventListener('resize', () => fitPrint());

/** Whether a guide is open on screen (idlesleep.js keeps the screen awake then). */
export const guideOpen = () => ui?.view === 'guides' && Boolean(ui.guideId);

// ---------- the screens ----------

export function viewGuides() {
  const kid = kidById(ui.kidId);
  if (!kid) { ui.view = 'kid'; ui.guideId = null; return ''; }
  let info = ui.guideId && guideInfo(ui.guideId);
  if (info?.show && !info.show(kid)) info = null;
  if (ui.guideId && !info) ui.guideId = null;
  return info ? stepHtml(kid, info) : shelfHtml(kid);
}

function shelfHtml(kid) {
  const list = shelfGuides(kid);
  const done = list.filter((g) => guideDone(kid, g.id)).length;
  const paints = list.filter((g) => g.paint);
  const card = (g) => {
    const d = guideDone(kid, g.id);
    const guide = g.make(kid);
    const finished = guide.steps[guide.steps.length - 1].svg;
    return `<div class="guide-card${d ? ' done' : ''}" data-id="${esc(g.id)}">
      <button class="guide-go" data-action="guide-open" data-id="${esc(g.id)}" aria-label="${esc(g.title)}${d ? ', done' : ''}">
        <span class="guide-thumb" aria-hidden="true">${finished}</span>
        <b>${esc(g.icon)} ${esc(g.title)}</b>
        <small>${esc(g.blurb)} ${guide.steps.length - 1} steps.</small>
      </button>
      <div class="guide-btns">${g.battle ? `<button class="btn guide-battle" data-action="battle-open" data-id="${esc(g.id)}">⚔️ Battle screen</button>` : ''}<button class="btn ghost guide-print" data-action="guide-print" data-id="${esc(g.id)}" aria-label="Print ${esc(g.title)}">🖨️ Print</button></div>
      ${d ? `<span class="guide-mark${ui.guideJust === g.id ? ' pop' : ''}" title="Done on ${esc(d)}">✔ ${esc(g.did || 'I did it!')}</span>` : ''}
    </div>`;
  };
  return `
    <div class="screen guides guide-shelf" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="guides-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>📚 Guide shelf</b><small>${esc(kid.name)}'s how-to guides · ${done} of ${list.length} done</small></div>
      </header>
      <p class="muted guide-intro">Learn to make a real thing, one step at a time. Tap a guide to start, and do it again whenever you like!</p>
      <div class="guide-grid">${list.filter((g) => !g.paint).map(card).join('')}</div>
      ${paints.length ? `<h3 class="guide-sec">🎨 Paint your figures</h3>
      <p class="muted guide-intro">A guide for each figure you have made at the workshop bench, from the bare print to the finished paint job.</p>
      <div class="guide-grid">${paints.map(card).join('')}</div>` : ''}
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
    : `<button class="btn huge gd-did" data-action="guide-did" data-id="${esc(info.id)}">🎉 ${esc(info.did || 'I did it!')}</button>`;
  return `
    <div class="screen guides guide-step${at === 0 ? ' need' : ''}" style="--kid:${esc(kid.color)}" data-step="${at}" data-last="${last}">
      <header class="gd-head">
        <button class="btn ghost round" data-action="guide-close" aria-label="Back to the guide shelf">✕</button>
        <div class="gd-title"><b>${esc(info.title)}</b><small>${at === 0 ? 'Before you start' : `Step ${at} of ${last}`}</small></div>
        <button class="btn ghost gd-print" data-action="guide-print" data-id="${esc(info.id)}" aria-label="Print this guide">🖨️ Print</button>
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
  // from the workshop bench's Made tab: straight into a figure's painting guide
  'guide-paint': (el) => { ui.view = 'guides'; ui.guideId = el.dataset.id; ui.guideStep = 0; ui.guideJust = null; sounds.tap(); render(); window.scrollTo(0, 0); },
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
    const cheer = info.cheer || (info.did ? ['Good game!', 'Good game again!'] : ['You did it!', 'You did it again!']);
    toast(`${first ? cheer[0] : cheer[1]} ${info.title} ✔`);
    ui.guideJust = id;
    toShelf();
  },
  'guide-print': (el) => {
    const kid = kidById(ui.kidId);
    const info = guideInfo(el.dataset.id);
    if (!kid || !info) return;
    sounds.tap();
    openPrint(kid, info);
  },
  'guide-print-close': () => closePrint(),
  'guide-print-go': () => window.print(),
  // the parent's Today: "Seen it" (optional; the badge's stitching turns gold)
  'guide-seen': (el) => {
    const kid = kidById(el.dataset.kid);
    const info = guideInfo(el.dataset.id);
    if (!kid || !info || !seeGuide(kid, info.id, today())) return;
    save();
    toast(`Seen! ${kid.name}'s ${info.title} badge has gold stitching now.`);
    render();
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
