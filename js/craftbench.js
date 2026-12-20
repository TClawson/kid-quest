// The Craft House's workbench (the `bench` station, crafthouse.js): where a kid puts materials from
// their jars (craftmats.js) together to find things to make (craftrecipes.js), like crafting in
// Minecraft. Three tabs:
// - Bench: the jars on a shelf (a tap puts one on the bench) and the bench itself, a pile for each
//   kind (a tap takes one back; at most MAX_KINDS kinds). Piles that go together in something not
//   found yet spark. "Try" says what happened: a find (a pop-up with its picture), a thing already
//   found, or a hint. Trying never costs anything: the materials stay in their jars.
// - Recipe book: a page for each squad here now, a card for each thing: found ones in full, the
//   others as a shadow with a riddle; a hero as a question mark until three of its squad's troopers
//   are made. The squads still to come and the wood-and-print kits have their own page.
// - Swap & gift: three of one kind for one of the kid's choice (never a Prism, never one still to
//   come), and one material a day given to a brother or sister who has picked a squad (theirs on
//   this device is written here; one on their own device gets two fields of their cloud document,
//   cloud.js giveMaterial). A gift shows on their bench for three days.
// Brothers' and sisters' finds of the last week show on the bench as news: that something was
// found and one material that was in it, never the whole mix (craftrecipes.js siblingNews).
//
// The pictures are the figures' Blender renders cut down to pixels, one sheet per squad
// (icons/workshop/<squad>.png: a row per recipe in book order, a column per pose, PIC_W x PIC_H each);
// a shadow is the same picture filled with one color. What's on the bench (ui.bench) is not saved.
// app.js loads this module when a kid first walks up to the bench.

import { ui, state, kidById, render, save, toast, today, openModal, closeModal, confirmModal, family, cloudCfg } from './ctx.js';
import { loadCloud } from './sync-ui.js';
import {
  MATERIALS, matById, matIcon, jar, addMaterial, useMaterial, swapTargets, SWAP_GIVE, starterOf, startStarter, starterDay,
  bagTotal, STARTER_DAYS, mapMaterials, claimWeek, claimedWeek, canGive, giveOut, giftEntry, receiveGift, recentGifts,
} from './craftmats.js';
import {
  MAX_KINDS, SQUADS, KITS_LATER, squadById, squadRecipes, recipeById, cleanMix, tryMix, sparks, hasFound, foundOn,
  riddleFor, heroAwake, HERO_AFTER, troopersMade, mixTotal, poseOf, cantMake, missingFor, askToMake, waitingList,
  printedList, squadShelf, sayYes, sayNotNow, markPrinted, printFile, extraPrints, PRINT_FOLDER, siblingNews,
} from './craftrecipes.js';
import { icon } from './iconart.js';
import { dayOfWeek, weeklyRewardInfo, weekStart, addDays } from './logic.js';
import { sounds } from './fx.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A picture's size in art pixels (a cell of a squad's sheet). */
export const PIC_W = 64;
export const PIC_H = 80;
/** A squad's sheet of pictures. */
export const sheetUrl = (squad) => `icons/workshop/${squad}.png`;

/** Where a recipe's pose sits on its squad's sheet: [x, y] in art pixels, or null (no picture). */
export function picCell(recipe, pose = 0) {
  const row = squadRecipes(recipe.squad).filter((r) => !r.later).indexOf(recipe);
  if (row < 0 || recipe.later || pose < 0 || pose >= (recipe.poses?.length || 0)) return null;
  return [pose * PIC_W, row * PIC_H];
}

// ---------- the bench's own state (not saved) ----------

function bench() {
  ui.bench ||= { tab: 'bench', mix: {}, said: null, squad: 'rangers', give: null, get: null, giftTo: null, giftMat: null };
  return ui.bench;
}

/** What is left in a jar with the bench's pile taken out. */
const leftIn = (kid, id) => jar(kid, id) - (bench().mix[id] || 0);

// ---------- the screen ----------

export function viewBench() {
  const kid = kidById(ui.kidId);
  if (!kid) { ui.view = 'kid'; return ''; }
  const b = bench();
  // a pile can't be more than the jar holds (a sibling's gift spent elsewhere, another device)
  for (const id of Object.keys(b.mix)) { b.mix[id] = Math.min(b.mix[id], jar(kid, id)); if (!b.mix[id]) delete b.mix[id]; }
  const tab = (id, label) => `<button class="bn-tab${b.tab === id ? ' on' : ''}" data-action="bench-tab" data-tab="${id}" aria-pressed="${b.tab === id}">${label}</button>`;
  const head = `
      <header class="kid-head">
        <button class="btn ghost round" data-action="bench-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>🔧 Workbench</b><small>${esc(kid.name)}'s bench</small></div>
      </header>`;
  // the first visit: pick a starter squad
  if (!starterOf(kid)) return `<div class="screen bench" style="--kid:${esc(kid.color)}">${head}${starterPickHtml()}</div>`;
  const body = b.tab === 'book' ? bookHtml(kid) : b.tab === 'swap' ? swapHtml(kid) : b.tab === 'made' ? madeHtml(kid) : benchHtml(kid);
  return `
    <div class="screen bench" style="--kid:${esc(kid.color)}">
      ${head}
      ${starterLine(kid)}${giftLine(kid)}${weekPickHtml(kid)}
      <nav class="bn-tabs">${tab('bench', 'Bench')}${tab('book', 'Recipe book')}${tab('swap', 'Swap & gift')}${tab('made', 'Made')}</nav>
      ${body}
    </div>`;
}

// ---------- brothers and sisters ----------

const firstName = (k) => String(k?.name || '').trim().split(/\s+/)[0];

/**
 * The kid's brothers and sisters: [{ id, name, color, local, started, found }], each once, this
 * device's first (in full), then the others from the cloud (family.buddies). started: they have
 * picked a squad at the workbench (only they can get a gift); found: what they have found there.
 */
export function siblingsOf(meId, kids = state.kids, buddies = family?.buddies) {
  const seen = new Set([meId]);
  const out = [];
  for (const k of kids || []) {
    if (!k?.id || seen.has(k.id)) continue;
    seen.add(k.id);
    out.push({ id: k.id, name: k.name, color: k.color, local: true, started: Boolean(starterOf(k)), found: k.craft?.found || {} });
  }
  for (const b of buddies || []) {
    if (!b?.id || seen.has(b.id)) continue;
    seen.add(b.id);
    out.push({ id: b.id, name: b.name, color: b.color, local: false, started: Boolean(b.benchStarted), found: b.benchFound || {} });
  }
  return out;
}

const nameOf = (id) => firstName(kidById(id) || (family?.buddies || []).find((b) => b.id === id)) || 'Someone';

/** The banner for gifts from the last three days (the newest, and how many more). */
function giftLine(kid) {
  const gifts = recentGifts(kid, today());
  if (!gifts.length) return '';
  const g = gifts[0];
  const when = g.d === today() ? 'today' : `on ${dayName(g.d)}`;
  const more = gifts.length > 1 ? ` (and ${gifts.length - 1} more gift${gifts.length > 2 ? 's' : ''} this week)` : '';
  return `<p class="bn-banner bn-gift">🎁 ${esc(nameOf(g.from))} gave you 1 ${esc(matById(g.m).name)} ${when}!${more}</p>`;
}

/** Brothers' and sisters' finds of the last week, as news on the bench. */
function newsHtml(kid) {
  const news = siblingNews(siblingsOf(kid.id), today());
  if (!news.length) return '';
  return `<ul class="bn-news">${news.map((n) => {
    const r = recipeById(n.r);
    const when = n.d === today() ? 'today' : `on ${dayName(n.d)}`;
    return `<li>📣 ${hasFound(kid, n.r)
      ? `${esc(firstName(n))} found the ${esc(r.name)} too, ${when}.`
      : `${esc(firstName(n))} found something new ${when}! It had ${esc(matById(n.m).name)} in it.`}</li>`;
  }).join('')}</ul>`;
}

// ---------- the starter week (craftmats.js) ----------

/** The first trooper of a squad: the starter week's tutorial recipe. */
const tutorialOf = (squad) => squadRecipes(squad).find((r) => r.kind === 'trooper' && !r.later);
/** The tutorial recipe while it is shown openly: in the starter week (or while its bag lasts), until it is found. */
function tutorialFor(kid) {
  const st = starterOf(kid);
  const r = st && tutorialOf(st.sq);
  if (!r || hasFound(kid, r.id)) return null;
  return starterDay(kid, today()) > 0 || bagTotal(kid) > 0 ? r : null;
}
const mixWords = (mix) => Object.entries(mix).map(([id, n]) => `${n} ${matById(id).name}`).join(' and ');

function starterPickHtml() {
  const squads = SQUADS.filter((sq) => !sq.later);
  return `
    <section class="bn-starter">
      <h2 class="bn-h">Pick your starter squad</h2>
      <p class="bn-help">For your first ${STARTER_DAYS} days at the workbench, every game you play finds a material for your starter squad: enough to make all five of its troopers. You can find the other squads later.</p>
      <div class="bn-grid bn-squads">${squads.map((sq) => `
        <div class="bn-card bn-squad sq-${esc(sq.id)}">
          <div class="bn-lineup">${squadRecipes(sq.id).filter((r) => r.kind === 'trooper' && !r.later).map((r) => `<canvas class="bn-pic" data-pic="${esc(r.id)}" data-pose="0" data-shadow="1" width="${PIC_W}" height="${PIC_H}" aria-hidden="true"></canvas>`).join('')}</div>
          <b>${esc(sq.name)}</b><small>${esc(sq.about)}</small>
          <button class="btn" data-action="bench-starter" data-squad="${esc(sq.id)}">Pick the ${esc(sq.name)}</button>
        </div>`).join('')}</div>
    </section>`;
}

/** The line over the tabs in the starter week, and after it while the bag lasts. */
function starterLine(kid) {
  const st = starterOf(kid);
  const day = starterDay(kid, today());
  const left = bagTotal(kid);
  const name = squadById(st.sq).name;
  if (day && left) return `<p class="bn-banner">🌟 Starter week, day ${day} of ${STARTER_DAYS}: every game you play finds a material for the ${esc(name)}. ${left} more to come.</p>`;
  if (left) return `<p class="bn-banner">🌟 Your finds still bring materials for the ${esc(name)}: ${left} more to come.</p>`;
  return '';
}

/** A chore week's material: this week's or last week's, once each, when every school day was done. */
function weeksToPick(kid) {
  const now = today();
  const lastSunday = addDays(weekStart(now), -1);
  return [weeklyRewardInfo(state, kid, lastSunday), weeklyRewardInfo(state, kid, now)]
    .filter((w) => w.earned && !claimedWeek(kid, w.monday)).map((w) => w.monday);
}
function weekPickHtml(kid) {
  const [monday] = weeksToPick(kid);
  if (!monday) return '';
  return `<div class="bn-banner bn-week">🧹 You did all your chores this week! Pick a map material for your jar:
    <span class="bn-week-picks">${mapMaterials().map((id) => `<button class="jar" data-action="bench-week" data-monday="${esc(monday)}" data-mat="${esc(id)}">${icon(matIcon(id))}<b>+1</b><small>${esc(matById(id).name)}</small></button>`).join('')}</span></div>`;
}

function jarButton(kid, m, action) {
  if (m.later) return '<div class="jar later" aria-label="A covered jar"><span class="jar-cover" aria-hidden="true">?</span><small>Later</small></div>';
  const n = action === 'bench-add' ? leftIn(kid, m.id) : jar(kid, m.id);
  return `<button class="jar${n ? '' : ' empty'}" data-action="${action}" data-mat="${m.id}" ${n ? '' : 'disabled'} aria-label="${esc(m.name)}: ${n}">${icon(matIcon(m.id))}<b>${n}</b><small>${esc(m.name)}</small></button>`;
}
const shelfOrder = () => [...MATERIALS.filter((m) => !m.later), ...MATERIALS.filter((m) => m.later)];

function benchHtml(kid) {
  const b = bench();
  const mix = cleanMix(b.mix);
  const ids = Object.keys(mix);
  const lit = new Set(sparks(kid, mix).flat());
  const full = ids.length >= MAX_KINDS;
  const piles = ids.map((id) => `<button class="bn-pile${lit.has(id) ? ' spark' : ''}" data-action="bench-take" data-mat="${id}" aria-label="Take one ${esc(matById(id).name)} back (${mix[id]} on the bench)">${icon(matIcon(id))}<b>${mix[id]}</b></button>`).join('');
  return `
    ${tutorialFor(kid) ? `<p class="bn-say near bn-tut">Your first recipe, the ${esc(tutorialFor(kid).name)}: put ${esc(mixWords(tutorialFor(kid).mix))} on the bench and tap Try!</p>` : ''}
    <p class="bn-help">Tap a jar to put one on the bench. Tap the bench to take one back. Trying is free: everything goes back in the jars.</p>
    ${newsHtml(kid)}
    <div class="jar-shelf bn-shelf">${shelfOrder().map((m) => (full && !mix[m.id] && !m.later
    ? `<button class="jar empty" disabled aria-label="${esc(m.name)}: the bench holds ${MAX_KINDS} kinds">${icon(matIcon(m.id))}<b>${leftIn(kid, m.id)}</b><small>${esc(m.name)}</small></button>`
    : jarButton(kid, m, 'bench-add'))).join('')}</div>
    <div class="bn-mat${ids.length ? '' : ' empty'}">${piles || '<span class="bn-empty">The bench is empty</span>'}</div>
    ${b.said ? `<p class="bn-say ${esc(b.said.kind)}" role="status">${esc(b.said.text)}</p>` : ''}
    <div class="bn-buttons">
      <button class="btn huge bn-try" data-action="bench-try" ${mixTotal(mix) ? '' : 'disabled'}>✨ Try</button>
      ${ids.length ? '<button class="btn ghost bn-clear" data-action="bench-clear">Clear</button>' : ''}
    </div>
    ${waitingHtml(kid)}`;
}

/** What waits for a grown-up, on the bench with a tag. */
function waitingHtml(kid) {
  const list = waitingList(kid);
  if (!list.length) return '';
  return `<h3 class="bn-h">Waiting for a grown-up</h3>
    <div class="bn-waits">${list.map((m) => `<div class="bn-wait sq-${esc(m.recipe.squad)}">
      ${picHtml(m.recipe, m.p, 'small')}
      <span><b>${esc(m.recipe.name)}</b><small>${esc(poseOf(m.recipe, m.p)?.[1] || '')} · asked on ${esc(dayName(m.d))}</small></span>
      <span class="bn-tag ${m.s === 'yes' ? 'yes' : ''}">${m.s === 'yes' ? 'Printing soon!' : 'Waiting'}</span>
    </div>`).join('')}</div>`;
}

/** A picture of a recipe's pose (drawn from its sheet once on the screen). */
function picHtml(recipe, pose, size = '') {
  const i = Math.max(0, recipe.poses.findIndex((p) => p[0] === pose));
  return `<canvas class="bn-pic ${size}" data-pic="${esc(recipe.id)}" data-pose="${i}" width="${PIC_W}" height="${PIC_H}" aria-hidden="true"></canvas>`;
}
const dayName = (day) => (day ? WEEKDAY[dayOfWeek(day)] : '');

// ---------- the shelf of things made ----------

function madeHtml(kid) {
  const printed = printedList(kid);
  const squads = SQUADS.filter((sq) => !sq.later);
  const pages = squads.map((sq) => {
    const sh = squadShelf(kid, sq.id);
    const mine = printed.filter((m) => m.recipe.squad === sq.id);
    return `<section class="bn-shelfpage sq-${esc(sq.id)}">
      <h3 class="bn-h">${esc(sq.name)} <span class="bn-count">${sh.made} of ${sh.troopers} troopers</span>${sh.hero ? ' <span class="bn-count">and the hero!</span>' : ''}</h3>
      ${mine.length ? `<div class="bn-made">${mine.map((m) => `<figure class="bn-pose">${picHtml(m.recipe, m.p)}<figcaption>${esc(m.recipe.name)}<small>${esc(poseOf(m.recipe, m.p)?.[1] || '')}</small></figcaption></figure>`).join('')}</div>`
    : `<p class="bn-help">None yet.</p>`}
    </section>`;
  }).join('');
  return `
    <p class="bn-help">${printed.length ? 'Everything a grown-up has printed for you.' : 'Nothing made yet. Find something in the recipe book, pick a pose and ask a grown-up to print it!'}</p>
    ${pages}`;
}

const sinceWords = (day) => (day ? `Found on ${WEEKDAY[dayOfWeek(day)]}` : '');

function cardHtml(kid, r) {
  const squad = squadById(r.squad);
  if (r.later) {
    return `<div class="bn-card later"><span class="bn-q" aria-hidden="true">?</span><b>${esc(r.name)}</b><small>${esc(r.riddles[0])}</small></div>`;
  }
  if (r.kind === 'hero' && !heroAwake(kid, r.squad) && !hasFound(kid, r.id)) {
    const made = troopersMade(kid, r.squad);
    return `<div class="bn-card asleep"><span class="bn-q" aria-hidden="true">?</span><b>${esc(squad.name)} hero</b><small>Something big wakes after you make ${HERO_AFTER} ${esc(squad.name)}. (${Math.min(made, HERO_AFTER)} of ${HERO_AFTER} made)</small></div>`;
  }
  if (tutorialFor(kid) === r) {
    return `<div class="bn-card tutorial">
        <canvas class="bn-pic" data-pic="${esc(r.id)}" data-pose="0" width="${PIC_W}" height="${PIC_H}" aria-hidden="true"></canvas>
        <b>${esc(r.name)}</b><small>Your first recipe: ${esc(mixWords(r.mix))}. Put them on the bench and tap Try!</small>
      </div>`;
  }
  if (hasFound(kid, r.id)) {
    return `<button class="bn-card found" data-action="bench-show" data-id="${esc(r.id)}" aria-label="${esc(r.name)}">
        <canvas class="bn-pic" data-pic="${esc(r.id)}" data-pose="0" width="${PIC_W}" height="${PIC_H}" aria-hidden="true"></canvas>
        <b>${esc(r.name)}</b><small>${esc(sinceWords(foundOn(kid, r.id)))} · ${r.poses.length} ${r.poses.length === 1 ? 'pose' : 'poses'}</small>
      </button>`;
  }
  return `<div class="bn-card shadow">
      <canvas class="bn-pic" data-pic="${esc(r.id)}" data-pose="0" data-shadow="1" width="${PIC_W}" height="${PIC_H}" aria-hidden="true"></canvas>
      <b>Not found yet</b><small>${esc(riddleFor(kid, r))}</small>
    </div>`;
}

function bookHtml(kid) {
  const b = bench();
  const here = SQUADS.filter((s) => !s.later);
  if (!here.some((s) => s.id === b.squad) && b.squad !== 'more') b.squad = here[0].id;
  const tab = (id, label) => `<button class="bn-stab${b.squad === id ? ' on' : ''}" data-action="bench-squad" data-squad="${id}" aria-pressed="${b.squad === id}">${esc(label)}</button>`;
  let page;
  if (b.squad === 'more') {
    page = `
      <p class="bn-help">More squads come later, each with its own map material.</p>
      <div class="bn-grid">${SQUADS.filter((s) => s.later).map((s) => `<div class="bn-card later"><span class="bn-q" aria-hidden="true">?</span><b>${esc(s.name)}</b><small>Comes later</small></div>`).join('')}</div>
      <p class="bn-help">Wood and print kits come later too: a few printed parts and a little woodworking.</p>
      <div class="bn-grid">${KITS_LATER.map((k) => `<div class="bn-card later kit"><span class="bn-q" aria-hidden="true">?</span><b>${esc(k)}</b><small>Comes later</small></div>`).join('')}</div>`;
  } else {
    const squad = squadById(b.squad);
    const list = squadRecipes(squad.id);
    const found = list.filter((r) => hasFound(kid, r.id)).length;
    page = `
      <p class="bn-help"><b>${esc(squad.name)}</b> · ${esc(squad.about)} <span class="bn-count">${found} of ${list.filter((r) => !r.later).length} found</span></p>
      <div class="bn-grid sq-${esc(squad.id)}">${list.map((r) => cardHtml(kid, r)).join('')}</div>`;
  }
  return `
    <nav class="bn-stabs">${here.map((s) => tab(s.id, s.name)).join('')}${tab('more', 'Coming later')}</nav>
    ${page}`;
}

function swapHtml(kid) {
  const b = bench();
  const can = MATERIALS.filter((m) => !m.later && jar(kid, m.id) >= SWAP_GIVE);
  if (b.give && !can.some((m) => m.id === b.give)) b.give = null;
  const targets = b.give ? swapTargets(b.give) : [];
  if (b.get && !targets.includes(b.get)) b.get = null;
  const pick = (m, on, action, extra = '') => `<button class="jar${on ? ' picked' : ''}" data-action="${action}" data-mat="${m.id}" aria-pressed="${on}" ${extra}>${icon(matIcon(m.id))}<b>${action === 'swap-give' ? jar(kid, m.id) : '+1'}</b><small>${esc(m.name)}</small></button>`;
  return `
    <p class="bn-help">Swap ${SWAP_GIVE} of one kind for 1 of your choice. Prisms are too rare to swap for.</p>
    <h3 class="bn-h">1. Give ${SWAP_GIVE} of</h3>
    ${can.length ? `<div class="jar-shelf bn-shelf">${can.map((m) => pick(m, b.give === m.id, 'swap-give')).join('')}</div>` : `<p class="bn-say">You need ${SWAP_GIVE} of one kind to swap. Keep playing games to fill your jars!</p>`}
    ${b.give ? `<h3 class="bn-h">2. Get 1</h3>
    <div class="jar-shelf bn-shelf">${targets.map((id) => pick(matById(id), b.get === id, 'swap-get')).join('')}</div>` : ''}
    ${b.give && b.get ? `<div class="bn-buttons"><button class="btn huge" data-action="swap-go">Swap ${SWAP_GIVE} ${esc(matById(b.give).name)} for 1 ${esc(matById(b.get).name)}</button></div>` : ''}
    ${giftHtml(kid)}`;
}

/** The gift corner: one material a day to a brother or sister who has picked a squad. */
function giftHtml(kid) {
  const b = bench();
  const sibs = siblingsOf(kid.id).filter((s) => s.started);
  const have = MATERIALS.filter((m) => !m.later && jar(kid, m.id) >= 1);
  if (b.giftTo && !sibs.some((s) => s.id === b.giftTo)) b.giftTo = null;
  if (b.giftMat && !have.some((m) => m.id === b.giftMat)) b.giftMat = null;
  const head = '<h3 class="bn-h bn-gift-h">🎁 Give a gift</h3><p class="bn-help">Give 1 material to a brother or sister. One gift a day.</p>';
  const gave = kid.craft?.gave;
  if (!canGive(kid, today())) return `${head}<p class="bn-say">You gave ${esc(nameOf(gave.to))} 1 ${esc(matById(gave.m)?.name || '')} today. You can give another gift tomorrow.</p>`;
  if (!sibs.length) return `${head}<p class="bn-say">Gifts open once a brother or sister picks their squad at the workbench.</p>`;
  if (!have.length) return `${head}<p class="bn-say">Your jars are empty. Play games to find something to give!</p>`;
  const to = sibs.find((s) => s.id === b.giftTo);
  return `${head}
    <div class="bn-sibs">${sibs.map((s) => `<button class="btn bn-sib${s.id === b.giftTo ? ' picked' : ''}" data-action="gift-to" data-to="${esc(s.id)}" aria-pressed="${s.id === b.giftTo}" style="--sib:${esc(s.color || '#888')}">${esc(firstName(s))}</button>`).join('')}</div>
    ${to ? `<div class="jar-shelf bn-shelf">${have.map((m) => `<button class="jar${b.giftMat === m.id ? ' picked' : ''}" data-action="gift-mat" data-mat="${m.id}" aria-pressed="${b.giftMat === m.id}">${icon(matIcon(m.id))}<b>${jar(kid, m.id)}</b><small>${esc(m.name)}</small></button>`).join('')}</div>` : ''}
    ${to && b.giftMat ? `<div class="bn-buttons"><button class="btn huge" data-action="gift-go">🎁 Give 1 ${esc(matById(b.giftMat).name)} to ${esc(firstName(to))}</button></div>` : ''}`;
}

/** The bench opens (the `bench` station; the `shelf` station opens it on Made): as it was left, unless another kid left it. */
export function enterBench(tab = null) {
  const b = bench();
  if (b.kid !== ui.kidId) Object.assign(b, { tab: 'bench', mix: {}, squad: starterOf(kidById(ui.kidId))?.sq || 'rangers', give: null, get: null, giftTo: null, giftMat: null, kid: ui.kidId });
  if (tab) b.tab = tab;
  b.said = null;
  render();
}

// ---------- the pictures ----------

const sheets = new Map(); // squad -> { img, ok }
function sheet(squad, then) {
  let s = sheets.get(squad);
  if (!s) {
    const img = new Image();
    s = { img, ok: false, wait: [] };
    sheets.set(squad, s);
    img.onload = () => { s.ok = true; s.wait.splice(0).forEach((f) => f()); };
    img.onerror = () => { sheets.delete(squad); };
    img.src = sheetUrl(squad);
  }
  if (s.ok) then(s.img); else s.wait.push(() => then(s.img));
}

/** Draws a recipe's pose into a canvas (PIC_W x PIC_H): the picture, or its shadow in one color. */
export function drawPic(canvas, recipe, pose = 0, shadow = null) {
  const cell = picCell(recipe, pose);
  if (!cell) return;
  sheet(recipe.squad, (img) => {
    if (!canvas.isConnected) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, PIC_W, PIC_H);
    ctx.drawImage(img, cell[0], cell[1], PIC_W, PIC_H, 0, 0, PIC_W, PIC_H);
    if (shadow) {
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = shadow;
      ctx.fillRect(0, 0, PIC_W, PIC_H);
      ctx.globalCompositeOperation = 'source-over';
    }
    canvas.dataset.drawn = '1';
  });
}

/** After a redraw: every picture on the screen (and in a pop-up) is drawn from its sheet. */
export function mountBench(root) {
  for (const c of root.querySelectorAll('canvas[data-pic]:not([data-drawn])')) {
    const r = recipeById(c.dataset.pic);
    if (!r || r.later) continue;
    const shadow = c.dataset.shadow ? getComputedStyle(c).getPropertyValue('--shadow').trim() || '#000000' : null;
    drawPic(c, r, Number(c.dataset.pose) || 0, shadow);
  }
}

// ---------- what the buttons do ----------

const kidNow = () => kidById(ui.kidId);

/** The pop-up for a thing found: its poses big to pick from, what it costs, and the ask for a print. */
function showRecipe(r, fresh, pick = null) {
  const kid = kidNow();
  if (!kid) return;
  const squad = squadById(r.squad);
  const chosen = pick ?? (r.poses.length === 1 ? r.poses[0][0] : null);
  const poses = r.poses.map(([id, name], i) => `<button class="bn-pose pick${chosen === id ? ' on' : ''}" data-action="bench-pose" data-id="${esc(r.id)}" data-pose="${esc(id)}" data-fresh="${fresh ? 1 : ''}" aria-pressed="${chosen === id}">
      <canvas class="bn-pic big" data-pic="${esc(r.id)}" data-pose="${i}" width="${PIC_W}" height="${PIC_H}" aria-hidden="true"></canvas><span>${esc(name)}</span></button>`).join('');
  const cost = Object.entries(r.mix).map(([id, n]) => `<span class="bn-cost">${icon(matIcon(id))}<b>${n}</b> ${esc(matById(id).name)}</span>`).join('');
  const why = cantMake(kid, r, chosen || r.poses[0][0]);
  const missing = Object.entries(missingFor(kid, r)).map(([id, n]) => `${n} more ${matById(id).name}`).join(' and ');
  const lead = fresh
    ? `A new ${esc(squad.name)} ${r.kind === 'hero' ? 'hero' : 'trooper'} is in your recipe book. Your materials are still in their jars.`
    : `One of the ${esc(squad.name)}.`;
  openModal(`
    <h2>${esc(fresh ? `You found the ${r.name}!` : r.name)}</h2>
    <p class="bn-found-line">${lead} To make it for real, pick a pose:</p>
    <div class="bn-poses sq-${esc(squad.id)}" style="--n:${r.poses.length}">${poses}</div>
    <p class="bn-costs">It takes ${cost}</p>
    ${why === 'materials' ? `<p class="bn-help">You need ${esc(missing)}. Keep playing games to fill your jars!</p>` : ''}
    <div class="row end">
      <button class="btn ghost" data-action="modal-close">${fresh ? 'Later' : 'Close'}</button>
      <button class="btn" data-action="bench-make" data-id="${esc(r.id)}" data-pose="${esc(chosen || '')}" ${!why && chosen ? '' : 'disabled'}>🖨️ Ask a grown-up to print it</button>
    </div>`);
  const open = document.getElementById('modal');
  if (open) mountBench(open);
}

export const benchActions = {
  'bench-back': () => { ui.view = 'kid'; render(); },
  'bench-tab': (el) => { const b = bench(); b.tab = el.dataset.tab; b.said = null; sounds.tap(); render(); window.scrollTo(0, 0); },
  'bench-squad': (el) => { bench().squad = el.dataset.squad; sounds.tap(); render(); },
  'bench-add': (el) => {
    const kid = kidNow(); const b = bench(); const id = el.dataset.mat;
    if (!kid || !matById(id) || leftIn(kid, id) <= 0) return;
    if (!b.mix[id] && Object.keys(cleanMix(b.mix)).length >= MAX_KINDS) { toast(`The bench holds ${MAX_KINDS} kinds at once.`); return; }
    b.mix[id] = (b.mix[id] || 0) + 1;
    b.said = null;
    sounds.tap();
    render();
  },
  'bench-take': (el) => {
    const b = bench(); const id = el.dataset.mat;
    if (!b.mix[id]) return;
    b.mix[id] -= 1;
    if (!b.mix[id]) delete b.mix[id];
    b.said = null;
    sounds.tap();
    render();
  },
  'bench-clear': () => { const b = bench(); b.mix = {}; b.said = null; render(); },
  'bench-try': () => {
    const kid = kidNow(); const b = bench();
    if (!kid || !mixTotal(b.mix)) return;
    const res = tryMix(kid, b.mix, today());
    save();
    if (res.found && res.isNew) {
      b.said = { kind: 'found', text: `You found the ${res.found.name}!` };
      sounds.find();
      render();
      showRecipe(res.found, true);
      return;
    }
    b.said = res.found
      ? { kind: 'known', text: `You know this one: the ${res.found.name}. It's in your recipe book.` }
      : { kind: res.toward ? 'near' : 'miss', text: res.hint };
    sounds.tap();
    render();
  },
  'bench-show': (el) => {
    const kid = kidNow();
    const r = recipeById(el.dataset.id);
    if (!kid || !r || !hasFound(kid, r.id)) return;
    sounds.tap();
    showRecipe(r, false);
  },
  'bench-starter': (el) => {
    const kid = kidNow();
    const sq = squadById(el.dataset.squad);
    if (!kid || !sq || starterOf(kid)) return;
    confirmModal({
      title: `Start with the ${sq.name}?`,
      text: `For ${STARTER_DAYS} days every game you play finds a material for the ${sq.name}. You can find the other squads later.`,
      yes: `Pick the ${sq.name}`,
      onYes: () => {
        const now = kidNow();
        if (!now || !startStarter(now, sq.id, today())) return;
        save();
        sounds.find();
        const r = tutorialOf(sq.id);
        Object.assign(bench(), { tab: 'bench', squad: sq.id, said: null });
        toast(`Your starter week has begun! Play games to fill your jars, then make the ${r.name}.`);
        render();
        window.scrollTo(0, 0);
      },
    });
  },
  'bench-week': (el) => {
    const kid = kidNow();
    const id = el.dataset.mat;
    if (!kid || !weeksToPick(kid).includes(el.dataset.monday) || !claimWeek(kid, el.dataset.monday, id)) return;
    save();
    sounds.find();
    toast(`1 ${matById(id).name} is in your jar. Great chore week!`);
    render();
  },
  'bench-pose': (el) => {
    const r = recipeById(el.dataset.id);
    if (!r || !poseOf(r, el.dataset.pose)) return;
    sounds.tap();
    showRecipe(r, Boolean(el.dataset.fresh), el.dataset.pose);
  },
  'bench-make': (el) => {
    const kid = kidNow();
    const r = recipeById(el.dataset.id);
    if (!kid || !r) return;
    const key = `m${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
    const made = askToMake(kid, r, el.dataset.pose, today(), key);
    if (!made) return;
    save();
    closeModal();
    sounds.find();
    const b = bench();
    b.tab = 'bench';
    b.said = { kind: 'found', text: `Asked! A grown-up will print your ${r.name}.` };
    render();
    window.scrollTo(0, 0);
  },
  'swap-give': (el) => { const b = bench(); b.give = el.dataset.mat; b.get = null; sounds.tap(); render(); },
  'swap-get': (el) => { bench().get = el.dataset.mat; sounds.tap(); render(); },
  'swap-go': () => {
    const kid = kidNow(); const b = bench();
    if (!kid || !b.give || !b.get || jar(kid, b.give) < SWAP_GIVE || !swapTargets(b.give).includes(b.get)) return;
    const give = matById(b.give); const get = matById(b.get);
    confirmModal({
      title: `Swap ${SWAP_GIVE} ${give.name} for 1 ${get.name}?`,
      text: 'A swap can\'t be undone.',
      yes: 'Swap',
      onYes: () => {
        const now = kidNow();
        if (!now || jar(now, give.id) < SWAP_GIVE) return;
        useMaterial(now, give.id, SWAP_GIVE);
        addMaterial(now, get.id, 1);
        save();
        sounds.find();
        toast(`Swapped! 1 ${get.name} is in your jar.`);
        b.give = null; b.get = null;
        render();
      },
    });
  },
  'gift-to': (el) => { const b = bench(); b.giftTo = el.dataset.to; sounds.tap(); render(); },
  'gift-mat': (el) => { bench().giftMat = el.dataset.mat; sounds.tap(); render(); },
  'gift-go': () => {
    const kid = kidNow(); const b = bench();
    const to = kid && siblingsOf(kid.id).find((s) => s.id === b.giftTo && s.started);
    const mat = matById(b.giftMat);
    if (!kid || !to || !mat || jar(kid, mat.id) < 1 || !canGive(kid, today())) return;
    confirmModal({
      title: `Give ${firstName(to)} 1 ${mat.name}?`,
      text: 'It leaves your jar and goes in theirs. You can give one gift a day.',
      yes: 'Give it',
      onYes: () => {
        const now = kidNow();
        const local = kidById(to.id);
        if (!now || (!local && !cloudCfg)) return;
        const day = today();
        if (!giveOut(now, mat.id, to.id, day)) return;
        const key = `g${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
        const entry = giftEntry(now.id, mat.id, day);
        if (local) receiveGift(local, mat.id, key, entry);
        else loadCloud().then((mod) => mod.giveMaterial(cloudCfg.familyId, to.id, mat.id, key, entry)).catch((err) => console.error('Kid Quest gift', err));
        save();
        sounds.find();
        toast(`Given! ${firstName(to)} has your ${mat.name} now.`);
        b.giftTo = null; b.giftMat = null;
        render();
      },
    });
  },
};

// ---------- the grown-up's side: Parents › Today ----------

/** Whether any kid has a print waiting for a grown-up (app.js loads this module for the card then). */
export const anyWaiting = (kids) => (kids || []).some((k) => waitingList(k).length);

/** Parents › Today: every kid's ask for a 3D print, with Yes / Not now, then Download and Printed. */
export function makesCardHtml(kids) {
  const rows = (kids || []).flatMap((kid) => waitingList(kid).map((m) => ({ kid, ...m })));
  if (!rows.length) return '';
  return `<section class="card craft-seen craft-makes">
      <h2>🔧 Things to 3D print</h2>
      <p class="muted small">A kid found something at the Craft House workbench and spent their materials on it. Not now puts the materials back in their jars. Once you say yes, the card names its print file: a zip in the project files (${esc(PRINT_FOLDER)}) with the figure at game size (import it at 100% in Bambu Studio), its clip-ins and a README with the print settings.</p>
      ${rows.map(({ kid, key, recipe, p, d, s: st }) => {
    const pose = poseOf(recipe, p)?.[1] || '';
    const what = `${recipe.name} (${pose})`;
    const acts = st === 'ask'
      ? `<button class="btn" data-action="make-yes" data-kid="${esc(kid.id)}" data-key="${esc(key)}" aria-label="Yes: ${esc(kid.name)}'s ${esc(what)}">Yes</button>`
      : `${[[printFile(recipe, p), 'Print file'], ...extraPrints(recipe)].map(([file, words]) => `<span class="mk-file">📁 ${esc(words)}: <code>${esc(file)}</code> <button class="btn ghost small-btn" data-action="make-copy" data-file="${esc(file)}" aria-label="Copy the name ${esc(file)}">Copy</button></span>`).join('')}
         <button class="btn" data-action="make-printed" data-kid="${esc(kid.id)}" data-key="${esc(key)}" aria-label="Printed: ${esc(kid.name)}'s ${esc(what)}">✓ Printed</button>`;
    return `
        <div class="list-row cs-row mk-row sq-${esc(recipe.squad)}" data-kid="${esc(kid.id)}" data-key="${esc(key)}">
          ${picHtml(recipe, p, 'small')}
          <div class="grow"><b>${esc(kid.name)} asks for a 3D print: ${esc(what)}</b> <small class="muted">${st === 'yes' ? 'You said yes. Ready to print.' : `Asked on ${esc(dayName(d))}.`}</small></div>
          <span class="mk-acts">${acts}
          <button class="btn ghost" data-action="make-no" data-kid="${esc(kid.id)}" data-key="${esc(key)}" aria-label="Not now: ${esc(kid.name)}'s ${esc(what)}">Not now</button></span>
        </div>`;
  }).join('')}
    </section>`;
}

export const makeActions = {
  'make-copy': (el) => {
    const file = el.dataset.file;
    if (!file) return;
    const done = () => toast(`Copied ${file}. Find it in the project files: ${PRINT_FOLDER}.`);
    navigator.clipboard?.writeText(file).then(done, done) ?? done();
  },
  'make-yes': (el) => {
    const kid = kidById(el.dataset.kid);
    if (!sayYes(kid, el.dataset.key)) return;
    save();
    render();
  },
  'make-no': (el) => {
    const kid = kidById(el.dataset.kid);
    const m = kid?.craft?.made?.[el.dataset.key];
    const r = recipeById(m?.r);
    if (!r) return;
    confirmModal({
      title: `Not now: ${kid.name}'s ${r.name}?`,
      text: 'Their materials go back in their jars, and they can ask again.',
      yes: 'Not now',
      onYes: () => {
        const now = kidById(el.dataset.kid);
        if (!sayNotNow(now, el.dataset.key)) return;
        save();
        toast(`Not now: ${kid.name}'s materials are back in their jars.`);
        render();
      },
    });
  },
  'make-printed': (el) => {
    const kid = kidById(el.dataset.kid);
    const r = recipeById(kid?.craft?.made?.[el.dataset.key]?.r);
    if (!markPrinted(kid, el.dataset.key, today())) return;
    save();
    toast(`${kid.name}'s ${r.name} is on their shelf of things made.`);
    render();
  },
};

/** For tests: the bench's state. */
export function benchState() {
  const b = bench();
  return { tab: b.tab, mix: { ...b.mix }, said: b.said, squad: b.squad };
}

