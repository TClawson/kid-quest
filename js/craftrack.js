// The Craft House's page rack (the `rack` station, crafthouse.js): the coloring pages a kid has
// found, to print at home. The rack shows a card per page (the sheet small, its name, "Animal" or
// "Home", a "New" tag until it is first printed, else how often it was printed) under a line
// saying how much paper is left today. A page opens big, with its fact, "🖨️ Print" and
// "🙋 Ask a grown-up to print".
//
// A page the kid brought to life with the come-alive camera (craftlens.js; kid.craft.pages[<id>].a
// is its revision, craftalive.js) shows the kid's own animal: on its card the little living
// picture beside the sheet and an "Alive" tag in place of "New"; on its page the animal big on
// grass, alive (craftshow.js playStrip: a tap pokes it), with its name sign and "Alive since
// Tuesday". A picture is cut by the drawing it was colored on (craftpages.js pageFor). The
// picture comes from this device's store (craftstore.js); a page alive with no picture here was
// scanned on another device and says "Alive on another tablet". mountRack() draws the animals
// after each redraw.
//
// Which pages are on the rack (rackPages): starters always; an animal once that critter is in the
// kid's critter album (album.js); a home once one of its animals is on the rack; the ocean's
// starters unless the kid plays the little games (littlerules.js); its other pages by hiding in
// chores (chorefinds.js); and a page once found stays. Opening the rack keeps the day each page was found in
// kid.craft.pages[<id>] = { f, p } (f found on, p times printed).
//
// An ocean page comes in two drawings, true to nature and patterned (craftpages.js drawingsOf), and
// the kid picks one on its page: kid.craft.pages[<id>].s = 'patterned', or nothing for the first.
// The rack, Print and an ask (its s) show and print the picked one; both come alive as one animal.
//
// Paper: kid.craft.paper = { d: the day, n: sheets printed that day }. A kid prints on their
// own up to the family's daily number (craftrules.js pagesPerDay, a parent's setting),
// each tap of Print in the print view counting one sheet; with the paper used up only "Ask a
// grown-up" is left. Asking is always allowed: kid.craft.asks['page-<id>'] = { t: 'page', page,
// d }, one ask per page (two devices asking for the same page make one), at most MAX_ASKS open.
// The parent's Today lists the open asks (asksCardHtml); its Print opens the same print view with
// that kid's name, and printing settles the ask once (the ask goes, the sheet counts in the kid's
// day); "Not now" only removes the ask. An answered ask is deleted from the map: the entry is
// three levels deep, which store.js sends as its own field (DEEP), so the delete reaches every
// device. The asks map itself is never deleted, so an ask another device adds meanwhile stays.
//
// Sharing: a kid gives a brother or sister a page from their rack and keeps their own. The page
// lands in the sibling's kid.craft.shared[<pageId>] = { from: the giver's id, d }, which puts it
// on their rack (rackPages); opening the rack then finds it like any page. A sibling on this
// device is written here; one on their own device gets one field of their cloud document
// (cloud.js sharePage), like a December present. Who already has a page: this device's kids by
// their rack, the others by the found and shared pages their cloud document lists
// (cloud.js watchBuddies craftFound), and every kid has the starters.
//
// The print view sits over the whole app (like the camera test's, whose cr- classes it shares,
// and the guide shelf's): Back, Print, and the sheet at true size on the named page craftpage
// (css/craft.css). Android's back gesture closes it. Nothing opens in a new window or tab.
// app.js loads this module when it is first needed (the pages are big): the rack, or a parent's
// Today with an ask on it.

import { ui, state, kidById, render, save, toast, today, family, cloudCfg } from './ctx.js';
import { loadCloud } from './sync-ui.js';
import { PAGES, pageFor, drawingsOf } from './craftpages.js';
import { pageSvg } from './craftpage.js';
import { pagesPerDay, CRAFT_LOOK } from './craftrules.js';
import { dayOfWeek } from './logic.js';
import { playsLittle } from './littlerules.js';
import { sounds } from './fx.js';
import { loadArt, heldArt } from './craftstore.js';
import { isAlive, lookFor, extrasOf, sinceLine } from './craftalive.js';
import { pixelCanvas, signRgba, livePuppet, playStrip } from './craftshow.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The sets' names by a page's zone, printed at the top of its sheet and over its cards on the rack. */
export const SET_NAMES = { oak: 'Oak Hollow', reef: 'Coral Cove' };
export const setName = (page) => SET_NAMES[page?.zone] || SET_NAMES.oak;
/** What the rack says under a set's name. */
const SET_LINES = { reef: 'Harder pages with lots of small spaces. Pencils or thin markers work best. Pick how each animal looks before you print it.' };
/** The two ways an ocean animal is drawn, by its drawing's style. */
export const STYLES = { nature: 'True to nature', patterned: 'Patterned' };
/** How many asks for a grown-up's print a kid may have open at once. */
export const MAX_ASKS = 3;
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ---------- which pages are on a kid's rack ----------

const foundOn = (kid, id) => kid?.craft?.pages?.[id]?.f || null;

/**
 * The pages on a kid's rack, in page-number order: a page with no `find` (a starter); one with
 * find: { album: critterId } once that critter is in kid.critterAlbum (any photo); one a sibling
 * shared (kid.craft.shared[id]); a home with find: 'animals' once an animal page whose `home` is
 * its id is on the rack; one with find: 'older' unless the kid plays the little games; and any page
 * already found (kid.craft.pages[id].f: in a chore, say), whatever else changed.
 */
export function rackPages(kid, pages = PAGES) {
  const sorted = [...pages].sort((a, b) => a.n - b.n);
  const own = (p) => Boolean(foundOn(kid, p.id))
    || !p.find
    || Boolean(kid?.craft?.shared?.[p.id])
    || (p.find === 'older' && !playsLittle(kid))
    || (typeof p.find === 'object' && Boolean(p.find.album) && Boolean(kid?.critterAlbum?.[p.find.album]));
  const on = new Set(sorted.filter(own).map((p) => p.id));
  for (const p of sorted) {
    if (p.find === 'animals' && sorted.some((a) => a.kind === 'animal' && a.home === p.id && on.has(a.id))) on.add(p.id);
  }
  return sorted.filter((p) => on.has(p.id));
}

/**
 * The rack opens: each page on it with no entry yet is found today, { f: day, p: 0 }.
 * Returns the ids found now (empty when nothing changed, so nothing needs saving).
 */
export function findPages(kid, day, pages = PAGES) {
  if (!kid) return [];
  const fresh = rackPages(kid, pages).filter((p) => !foundOn(kid, p.id));
  if (!fresh.length) return [];
  kid.craft ||= {};
  kid.craft.pages ||= {};
  for (const p of fresh) kid.craft.pages[p.id] = { p: 0, ...(kid.craft.pages[p.id] || {}), f: day };
  return fresh.map((p) => p.id);
}

/** How often a kid has printed a page (0: never, which shows the "New" tag). */
export const timesPrinted = (kid, id) => kid?.craft?.pages?.[id]?.p || 0;

// ---------- the two drawings of an ocean page ----------

/** The style a kid picked for a page: 'patterned', or 'nature' (the page itself), as every page starts. */
export const styleOf = (kid, page) => (kid?.craft?.pages?.[page?.id]?.s === 'patterned' && drawingsOf(page).length > 1 ? 'patterned' : 'nature');
/** A page in a style: its patterned drawing, or the page. */
export const inStyle = (page, style) => (style === 'patterned' && drawingsOf(page).find((p) => p.style === 'patterned')) || page;
/** The kid picks a style for a page they have. Returns whether it changed. */
export function pickStyle(kid, page, style) {
  const e = kid?.craft?.pages?.[page?.id];
  if (!e || !STYLES[style] || drawingsOf(page).length < 2 || styleOf(kid, page) === style) return false;
  if (style === 'patterned') e.s = style; else delete e.s;
  return true;
}

// ---------- sharing with brothers and sisters ----------

/**
 * The brothers and sisters a kid can share a page with: [{ id, name, color, has }], `has` when the
 * page is on their rack already. kids: this device's (in full); buddies: the others' from the cloud
 * (family.buddies, each with craftFound); each kid once, this device's first.
 */
export function shareTargets(meId, pageId, kids = [], buddies = [], pages = PAGES) {
  const page = pages.find((p) => p.id === pageId);
  const seen = new Set([meId]);
  const out = [];
  for (const k of kids || []) {
    if (!k?.id || seen.has(k.id)) continue;
    seen.add(k.id);
    out.push({ id: k.id, name: k.name, color: k.color, has: rackPages(k, pages).some((p) => p.id === pageId) });
  }
  for (const b of buddies || []) {
    if (!b?.id || seen.has(b.id)) continue;
    seen.add(b.id);
    out.push({ id: b.id, name: b.name, color: b.color, has: !page?.find || (b.craftFound || []).includes(pageId) });
  }
  return out;
}

/** What a shared page writes on the sibling: kid.craft.shared[pageId]. */
export const shareEntry = (fromId, day) => ({ from: fromId, d: day });

/**
 * A sibling on this device gets a page shared with them. Returns whether it changed anything
 * (a page they have already, or one shared before, stays as it was).
 */
export function receivePage(kid, pageId, entry, pages = PAGES) {
  if (!kid || rackPages(kid, pages).some((p) => p.id === pageId)) return false;
  kid.craft ||= {};
  kid.craft.shared ||= {};
  kid.craft.shared[pageId] = { ...entry };
  return true;
}

/** Who shared a page with a kid ('' when nobody did, or the giver is unknown here). */
function sharedBy(kid, pageId) {
  const from = kid?.craft?.shared?.[pageId]?.from;
  if (!from) return '';
  const k = kidById(from) || (family?.buddies || []).find((b) => b.id === from);
  return k ? firstName(k) : '';
}

// ---------- paper ----------

/** Sheets a kid has printed on `day` (a new day starts at 0). */
export function paperUsed(kid, day) {
  const paper = kid?.craft?.paper;
  return paper && paper.d === day ? paper.n || 0 : 0;
}

/** Sheets a kid may still print on their own on `day`. */
export const paperLeft = (kid, settings, day) => Math.max(0, pagesPerDay(settings) - paperUsed(kid, day));

/** One sheet of a page printed: the page's count and the day's paper both go up by one. */
export function countSheet(kid, id, day) {
  kid.craft ||= {};
  kid.craft.pages ||= {};
  const e = kid.craft.pages[id] || {};
  kid.craft.pages[id] = { ...e, f: e.f || day, p: (e.p || 0) + 1 };
  kid.craft.paper = { d: day, n: paperUsed(kid, day) + 1 };
}

/** A kid's own Print: counts one sheet while the day's paper lasts. Returns whether it counted. */
export function kidPrint(kid, id, settings, day) {
  if (!kid || paperLeft(kid, settings, day) <= 0) return false;
  countSheet(kid, id, day);
  return true;
}

// ---------- asking a grown-up ----------

/** The key of a page's ask: the same on every device, so two asks for one page are one. */
export const askKey = (id) => `page-${id}`;

/** A kid's open asks for a print: [[key, ask]], oldest first. */
export function openAsks(kid) {
  return Object.entries(kid?.craft?.asks || {})
    .filter(([, a]) => a?.t === 'page' && a.page)
    .sort((x, y) => String(x[1].d).localeCompare(String(y[1].d)) || x[0].localeCompare(y[0]));
}

/** The open ask for a page, or null. */
export const pageAsk = (kid, id) => {
  const a = kid?.craft?.asks?.[askKey(id)];
  return a?.t === 'page' ? a : null;
};

/**
 * "Ask a grown-up to print": allowed with no paper left. Returns 'asked', 'open' (this page is
 * already asked for), 'full' (MAX_ASKS open already) or 'none' (no such page).
 */
export function askPage(kid, id, day, pages = PAGES) {
  if (!kid || !pages.some((p) => p.id === id)) return 'none';
  if (pageAsk(kid, id)) return 'open';
  if (openAsks(kid).length >= MAX_ASKS) return 'full';
  kid.craft ||= {};
  kid.craft.asks ||= {};
  const patterned = styleOf(kid, pages.find((p) => p.id === id)) === 'patterned';
  kid.craft.asks[askKey(id)] = { t: 'page', page: id, d: day, ...(patterned ? { s: 'patterned' } : {}) };
  return 'asked';
}

/**
 * A parent printed an ask: the ask goes and the sheet counts in the kid's `day`.
 * Returns whether there was an ask to settle (so a second print of the same ask counts nothing).
 */
export function settleAsk(kid, key, day) {
  const a = kid?.craft?.asks?.[key];
  if (!a) return false;
  delete kid.craft.asks[key];
  countSheet(kid, a.page, day);
  return true;
}

/** A parent's "Not now": the ask goes, nothing is counted. Returns whether there was one. */
export function dropAsk(kid, key) {
  if (!kid?.craft?.asks?.[key]) return false;
  delete kid.craft.asks[key];
  return true;
}

/** Every open ask for a page that exists, kid by kid: [{ kid, key, ask, page }], page in the style that was asked for. */
export function asksToPrint(kids, pages = PAGES) {
  const out = [];
  for (const kid of kids || []) {
    for (const [key, ask] of openAsks(kid)) {
      const page = pages.find((p) => p.id === ask.page);
      if (page) out.push({ kid, key, ask, page: inStyle(page, ask.s) });
    }
  }
  return out;
}

/**
 * The parent's Today: a card beside the guides' "Seen it" card with a row per open ask ("Ava asks
 * for a coloring page: Red fox (2 of 3 sheets used today)"), its Print and "Not now".
 * Nothing at all when no kid is asking.
 */
export function asksCardHtml(kids, settings, day, pages = PAGES) {
  const list = asksToPrint(kids, pages);
  if (!list.length) return '';
  const per = pagesPerDay(settings);
  return `<section class="card craft-seen craft-asks">
      <h2>🖍️ Coloring pages to print</h2>
      <p class="muted small">A kid asked a grown-up to print a page from the Craft House. Print opens the page with their name on it; once printed, the sheet counts in their day.</p>
      ${list.map(({ kid, key, page }) => `
        <div class="list-row cs-row ca-row" data-kid="${esc(kid.id)}" data-key="${esc(key)}">
          <span class="cs-ic" aria-hidden="true">🖍️</span>
          <div class="grow"><b>${esc(kid.name)} asks for a coloring page: ${esc(page.name)}${page.style ? ', patterned' : ''}</b> <small class="muted">(${paperUsed(kid, day)} of ${per} sheets used today)</small></div>
          <button class="btn" data-action="rack-ask-print" data-kid="${esc(kid.id)}" data-key="${esc(key)}" aria-label="Print ${esc(page.name)} for ${esc(kid.name)}">🖨️ Print</button>
          <button class="btn ghost" data-action="rack-ask-no" data-kid="${esc(kid.id)}" data-key="${esc(key)}" aria-label="Not now: ${esc(kid.name)}'s ${esc(page.name)}">Not now</button>
        </div>`).join('')}
    </section>`;
}

// ---------- words ----------

const firstName = (kid) => String(kid?.name || '').trim().split(/\s+/)[0];
const kindName = (p) => (p.kind === 'home' ? 'Home' : 'Animal');
const printedWords = (n) => (n === 1 ? 'Printed once' : `Printed ${n} times`);
const OUT_WORDS = 'Your paper for today is used up. More tomorrow.';

/** The line over the rack: how many more pages a kid can print today. */
export function paperLine(left) {
  if (left <= 0) return OUT_WORDS;
  return `You can print ${left} more ${left === 1 ? 'page' : 'pages'} today.`;
}

/** What an open ask says on its page. */
export const askedLine = (ask) => `Asked on ${WEEKDAY[dayOfWeek(ask.d)]}. Waiting for a grown-up.`;

/** The sheet as printed for a kid: their first name on it, the set's name at the top. */
export const sheetFor = (page, kid) => pageSvg(page, { kid: firstName(kid), set: setName(page) });

// ---------- the print view ----------

// mode 'kid': each Print counts a sheet while the paper lasts. mode 'parent': the first Print
// settles the ask (settled), and printing again counts nothing more.
const view = { el: null, kidId: null, page: null, mode: 'kid', key: null, settled: false };
const win = globalThis.window;

function barHtml() {
  const kid = kidById(view.kidId);
  const out = view.mode === 'kid' && paperLeft(kid, state.settings, today()) <= 0;
  return `<button class="btn ghost" data-action="rack-print-close">◂ Back</button>
      <b class="cr-title">🖨️ ${esc(view.page.name)} for ${esc(firstName(kid))}</b>
      <span class="cr-sp"></span>
      ${out ? `<span class="rk-out-bar">${esc(OUT_WORDS)}</span>` : '<button class="btn" data-action="rack-print-go">🖨️ Print</button>'}`;
}

function openPrint(kid, page, mode = 'kid', key = null) {
  view.el ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cr-print rk-print', hidden: true }));
  const already = !view.el.hidden && history.state?.kqRack === 'print';
  Object.assign(view, { kidId: kid.id, page, mode, key, settled: false });
  view.el.innerHTML = `<div class="cr-bar">${barHtml()}</div>
    <p class="cr-note">Print on Letter paper at full size: scale 100%, not "fit to page". Color, or black and white, both work.${page.fine ? ' Color it with pencils or thin markers.' : ''}</p>
    <div class="cr-pages"><div class="cr-page" data-page="${esc(page.id)}" data-kid="${esc(kid.id)}">${sheetFor(page, kid)}</div></div>`;
  view.el.hidden = false;
  view.el.scrollTop = 0;
  document.documentElement.classList.add('cr-print-open');
  fitPrint();
  // the back gesture closes the view, not the app
  if (!already) history.pushState({ ...(history.state || {}), kqRack: 'print' }, '');
}
function hidePrint() {
  if (!view.el || view.el.hidden) return;
  view.el.hidden = true; view.el.innerHTML = '';
  document.documentElement.classList.remove('cr-print-open');
  render();
}
function closePrint() {
  const back = history.state?.kqRack === 'print';
  hidePrint();
  if (back) history.back();
}
/** The 8.5-inch sheet zoomed to fit the screen; printing uses its real size. */
function fitPrint() {
  if (!view.el || view.el.hidden) return;
  view.el.style.setProperty('--k', Math.min(1, (win.innerWidth - 24) / (8.5 * 96)).toFixed(3));
}
win?.addEventListener('popstate', () => hidePrint());
win?.addEventListener('resize', () => fitPrint());

/** Print in the print view: counts the sheet (see view), then the device's print screen. */
function printNow() {
  const kid = kidById(view.kidId);
  if (!kid || !view.page) return;
  const day = today();
  if (view.mode === 'parent') {
    if (!view.settled && settleAsk(kid, view.key, day)) { save(); render(); }
    view.settled = true;
  } else {
    if (!kidPrint(kid, view.page.id, state.settings, day)) { view.el.querySelector('.cr-bar').innerHTML = barHtml(); return; }
    save();
    render();
  }
  win.print();
  if (view.mode === 'kid') view.el.querySelector('.cr-bar').innerHTML = barHtml();
}

// ---------- the screens ----------

/** For tests: what the rack is doing. */
export function rackState() {
  return { print: Boolean(view.el && !view.el.hidden), mode: view.mode, page: view.page?.id || null, settled: view.settled };
}

export function viewRack() {
  const kid = kidById(ui.kidId);
  if (!kid) { ui.view = 'kid'; ui.rackPage = null; return ''; }
  const pages = rackPages(kid);
  const page = ui.rackPage && pages.find((p) => p.id === ui.rackPage);
  if (ui.rackPage && !page) ui.rackPage = null;
  return page ? pageHtml(kid, page) : rackHtml(kid, pages);
}

const setIcon = (zone) => (zone === 'reef' ? '🌊' : '🌳');

function rackHtml(kid, pages) {
  const left = paperLeft(kid, state.settings, today());
  const sets = Object.keys(SET_NAMES).map((zone) => [zone, pages.filter((p) => (p.zone || 'oak') === zone)]).filter(([, list]) => list.length);
  const card = (p) => {
    const n = timesPrinted(kid, p.id);
    const alive = isAlive(kid, p.id); const art = alive && artHere(kid, p.id);
    const tag = alive ? '<span class="guide-mark rack-alive">Alive</span>' : n ? '' : '<span class="guide-mark rack-new">New</span>';
    return `<div class="guide-card rack-card${alive ? ' alive' : n ? '' : ' new'}" data-id="${esc(p.id)}">
        <button class="guide-go" data-action="rack-open" data-id="${esc(p.id)}" aria-label="${esc(p.name)}${alive ? ', alive' : n ? '' : ', new'}">
          <span class="guide-thumb rack-thumb" aria-hidden="true">${sheetFor(inStyle(p, styleOf(kid, p)), kid)}${art ? `<span class="rk-mini" data-alive-mini="${esc(p.id)}"></span>` : ''}</span>
          <b>${esc(p.name)}</b>
          <small>${kindName(p)} · ${n ? printedWords(n) : 'not printed yet'}${pageAsk(kid, p.id) ? ' · asked a grown-up' : ''}</small>
        </button>
        ${tag}
      </div>`;
  };
  return `
    <div class="screen rack page-rack" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="rack-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>🖍️ Coloring pages</b><small>${esc(kid.name)}'s page rack · ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}</small></div>
      </header>
      <p class="rack-paper${left ? '' : ' out'}">${esc(paperLine(left))}</p>
      ${sets.length > 1 ? `<div class="rack-jumps">${sets.map(([zone, list]) => `<button class="btn ghost" data-action="rack-set" data-set="${esc(zone)}">${setIcon(zone)} ${esc(SET_NAMES[zone])}: ${list.length} ${list.length === 1 ? 'page' : 'pages'}</button>`).join('')}</div>` : ''}
      ${sets.map(([zone, list]) => `${sets.length > 1 || zone !== 'oak' ? `<h2 class="rack-set" data-set="${esc(zone)}">${setIcon(zone)} ${esc(SET_NAMES[zone])}</h2>` : ''}${SET_LINES[zone] ? `<p class="rack-set-line">${esc(SET_LINES[zone])}</p>` : ''}
      <div class="guide-grid rack-grid">${list.map(card).join('')}</div>`).join('\n      ')}
    </div>`;
}

function pageHtml(kid, page) {
  const left = paperLeft(kid, state.settings, today());
  const ask = pageAsk(kid, page.id);
  const n = timesPrinted(kid, page.id);
  const alive = isAlive(kid, page.id); const art = alive && artHere(kid, page.id);
  const since = alive ? sinceLine(kid.craft.pages[page.id].d, today()) : '';
  const from = sharedBy(kid, page.id);
  return `
    <div class="screen rack rack-page${alive ? ' alive' : ''}" style="--kid:${esc(kid.color)}" data-id="${esc(page.id)}">
      <header class="gd-head">
        <button class="btn ghost round" data-action="rack-close" aria-label="Back to the page rack">✕</button>
        <div class="gd-title"><b>${esc(page.name)}</b><small>${kindName(page)} · ${alive ? 'Alive' : n ? printedWords(n) : 'New'}${alive && n ? ` · ${printedWords(n)}` : ''}</small></div>
      </header>
      <div class="rk-body">
        <figure class="gd-pic rk-sheet">${sheetFor(inStyle(page, styleOf(kid, page)), kid)}</figure>
        <div class="rk-side">
          ${art ? `<div class="rk-alive">
            <div class="rk-stage" data-alive-big="${esc(page.id)}"></div>
            <div class="rk-alive-row"><div class="cr-px rk-sign" data-alive-sign="${esc(page.id)}"></div><p class="rk-since">${esc(since)}</p></div>
            ${page.zone === 'reef' ? `<p class="rk-lives">It lives in ${esc(SET_NAMES.reef)}, out the back door.</p>` : ''}
          </div>` : alive && art === null ? `<p class="rk-since rk-elsewhere">Alive on another tablet</p>` : ''}
          ${page.fact ? `<p class="rk-fact">${esc(page.fact)}</p>` : ''}
          ${from ? `<p class="rk-from">🎁 ${esc(from)} shared this page with you.</p>` : ''}
          ${stylesHtml(kid, page)}
          <p class="rack-paper${left ? '' : ' out'}">${esc(paperLine(left))}</p>
          <div class="rk-buttons">
            ${left ? `<button class="btn huge rk-go" data-action="rack-print" data-id="${esc(page.id)}">🖨️ Print</button>` : ''}
            ${ask ? `<p class="rk-asked">${esc(askedLine(ask))}</p>` : `<button class="btn huge ghost rk-ask" data-action="rack-ask" data-id="${esc(page.id)}">🙋 Ask a grown-up to print</button>`}
          </div>
          ${shareHtml(kid, page)}
        </div>
      </div>
    </div>`;
}

/** On an ocean page: a button for each way it is drawn, the picked one pressed ('' for a page with one drawing). */
function stylesHtml(kid, page) {
  if (drawingsOf(page).length < 2) return '';
  const now = styleOf(kid, page);
  return `<div class="rk-styles" role="group" aria-label="How the ${esc(page.name)} is drawn">${Object.entries(STYLES).map(([style, words]) => `
            <button class="btn rk-style${style === now ? ' on' : ''}" data-action="rack-style" data-id="${esc(page.id)}" data-style="${style}" aria-pressed="${style === now}">${style === 'patterned' ? '🌸' : '🌿'} ${esc(words)}</button>`).join('')}
          </div>`;
}

// Shares made on this device this session, `<siblingId>:<pageId>`: the row says "has it" at once,
// before the sibling's cloud document comes back with the page.
const sharedNow = new Set();

/** Under a page: a button for each brother or sister who does not have it yet ('' when all do). */
function shareHtml(kid, page) {
  const list = shareTargets(kid.id, page.id, state.kids, family?.buddies)
    .map((t) => ({ ...t, has: t.has || sharedNow.has(`${t.id}:${page.id}`), now: sharedNow.has(`${t.id}:${page.id}`) }))
    .filter((t) => !t.has || t.now);
  if (!list.length) return '';
  return `<div class="rk-share">
            <p class="rk-share-title">Share this page with</p>
            <div class="rk-share-row">${list.map((t) => (t.has
    ? `<span class="rk-shared" style="--sib:${esc(t.color)}">✓ ${esc(firstName(t))} has it</span>`
    : `<button class="btn rk-share-go" style="--sib:${esc(t.color)}" data-action="rack-share" data-id="${esc(page.id)}" data-to="${esc(t.id)}" aria-label="Share ${esc(page.name)} with ${esc(firstName(t))}">🎁 ${esc(firstName(t))}</button>`)).join('')}</div>
          </div>`;
}

/** The rack opens (the `rack` station): pages on it are found today, then it is drawn. */
export function enterRack() {
  const kid = kidById(ui.kidId);
  if (kid && findPages(kid, today()).length) save();
  render();
}

// ---------- the living pictures ----------

const asking = new Set();   // pictures being looked for in the device's store
const moving = new Map();   // key, revision and look to the live puppet (made once: it takes a moment)

/**
 * Does this device hold the kid's picture of a page? true, null (no: scanned on another device),
 * or undefined while it is being looked for (then the rack is drawn again once it is known).
 */
function artHere(kid, id) {
  const row = heldArt(kid.id, id);
  if (row === undefined) {
    const key = `${kid.id}|${id}`;
    if (!asking.has(key)) {
      asking.add(key);
      loadArt(kid.id, id).finally(() => { asking.delete(key); if (ui.view === 'rack') render(); });
    }
    return undefined;
  }
  return row ? true : null;
}

function liveFor(kid, page) {
  const row = heldArt(kid.id, page.id); if (!row) return null;
  const key = `${kid.id}|${page.id}|${row.rev}|${CRAFT_LOOK}`;
  if (!moving.has(key)) {
    let set = null;
    const t = pageFor(page.id, row.doc.n);   // the drawing it was colored on
    try { set = { live: livePuppet(lookFor(row.doc, t), t), extras: extrasOf(row.doc) }; } catch { set = null; }
    moving.set(key, set);
  }
  return moving.get(key);
}

const toSet = (zone) => document.querySelector(`.rack-set[data-set="${zone}"]`)?.scrollIntoView({ block: 'start' });

/** After a redraw: each living picture on the rack or the page starts moving, one at a time so the screen comes up first. */
export function mountRack(root) {
  const kid = kidById(ui.kidId); if (!kid) return;
  const boxes = [...root.querySelectorAll('[data-alive-mini]:not([data-live]), [data-alive-big]:not([data-live])')];
  boxes.forEach((box) => { box.dataset.live = '1'; });
  const next = () => {
    const box = boxes.shift(); if (!box) return;
    if (box.isConnected) {
      const big = 'aliveBig' in box.dataset; const page = pageById(big ? box.dataset.aliveBig : box.dataset.aliveMini);
      const set = page && liveFor(kid, page);
      if (set && big) {
        const phone = window.innerWidth <= 700;
        box.player?.stop();
        box.player = playStrip(box, () => set.live, { span: phone ? 2 : 2.4, maxH: Math.max(150, window.innerHeight - 440), mid: true });
        const sign = box.parentElement?.querySelector('[data-alive-sign]');
        if (sign && set.extras.name) { const s = signRgba(set.extras.name); sign.replaceChildren(pixelCanvas(s.rgba, s.w, s.h, 200, 2)); }
      } else if (set) playStrip(box, () => set.live, { span: 1, room: 100, min: 0, stay: true, poke: false });   // a tap opens the page
    }
    setTimeout(next, 0);
  };
  setTimeout(next, 0);
}
// the big picture is drawn for the screen's size: a new size draws it again
win?.addEventListener('resize', () => {
  if (ui?.view !== 'rack') return;
  document.querySelectorAll('[data-alive-big][data-live]').forEach((box) => { delete box.dataset.live; });
  mountRack(document);
});

// ---------- what the buttons do ----------

export const pageById = (id) => PAGES.find((p) => p.id === id) || null;

export const rackActions = {
  'rack-back': () => { ui.view = 'kid'; ui.rackPage = null; render(); },
  'rack-open': (el) => { ui.rackPage = el.dataset.id; sounds.tap(); render(); window.scrollTo(0, 0); },
  'rack-close': () => {   // back to the top of the rack, or of the set the page is in further down
    const set = pageById(ui.rackPage)?.zone; ui.rackPage = null; render(); window.scrollTo(0, 0);
    if (set && set !== 'oak') toSet(set);
  },
  'rack-set': (el) => { sounds.tap(); toSet(el.dataset.set); },
  'rack-print': (el) => {
    const kid = kidById(ui.kidId);
    const page = pageById(el.dataset.id);
    if (!kid || !page) return;
    sounds.tap();
    openPrint(kid, inStyle(page, styleOf(kid, page)), 'kid');
  },
  'rack-style': (el) => {
    const kid = kidById(ui.kidId);
    const page = pageById(el.dataset.id);
    if (!page || !pickStyle(kid, page, el.dataset.style)) return;
    save();
    sounds.tap();
    render();
  },
  'rack-ask': (el) => {
    const kid = kidById(ui.kidId);
    const page = pageById(el.dataset.id);
    if (!kid || !page) return;
    const r = askPage(kid, page.id, today());
    if (r === 'asked') { save(); sounds.tap(); toast(`Asked! A grown-up will see your ${page.name} page.`); render(); return; }
    if (r === 'full') toast(`A grown-up already has your ${MAX_ASKS} asks. When they print one, you can ask again.`);
    render();
  },
  'rack-share': (el) => {
    const kid = kidById(ui.kidId);
    const page = pageById(el.dataset.id);
    const to = page && shareTargets(kid?.id, page.id, state.kids, family?.buddies).find((t) => t.id === el.dataset.to);
    if (!kid || !to || to.has) return;
    const entry = shareEntry(kid.id, today());
    const local = kidById(to.id);
    if (local) { receivePage(local, page.id, entry); save(); }
    else if (cloudCfg) loadCloud().then((mod) => mod.sharePage(cloudCfg.familyId, to.id, page.id, entry)).catch((err) => console.error('Kid Quest share', err));
    else return;
    sharedNow.add(`${to.id}:${page.id}`);
    sounds.tap();
    toast(`Shared! ${firstName(to)} has your ${page.name} page now.`);
    render();
  },
  'rack-print-close': () => closePrint(),
  'rack-print-go': () => printNow(),
  // the parent's Today
  'rack-ask-print': (el) => {
    const kid = kidById(el.dataset.kid);
    const ask = kid?.craft?.asks?.[el.dataset.key];
    const page = ask && pageById(ask.page);
    if (!page) return;
    openPrint(kid, inStyle(page, ask.s), 'parent', el.dataset.key);
  },
  'rack-ask-no': (el) => {
    const kid = kidById(el.dataset.kid);
    if (!dropAsk(kid, el.dataset.key)) return;
    save();
    toast(`Not now: ${kid.name}'s ask is cleared.`);
    render();
  },
};
