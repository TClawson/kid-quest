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
// - Swap: three of one kind for one of the kid's choice (never a Prism, never one still to come).
//
// The pictures are the figures' Blender renders cut down to pixels, one sheet per squad
// (icons/workshop/<squad>.png: a row per recipe in book order, a column per pose, PIC_W x PIC_H each);
// a shadow is the same picture filled with one color. What's on the bench (ui.bench) is not saved.
// app.js loads this module when a kid first walks up to the bench.

import { ui, kidById, render, save, toast, today, openModal, confirmModal } from './ctx.js';
import { MATERIALS, matById, matIcon, jar, addMaterial, useMaterial, swapTargets, SWAP_GIVE } from './craftmats.js';
import {
  MAX_KINDS, SQUADS, KITS_LATER, squadById, squadRecipes, cleanMix, tryMix, sparks, hasFound, foundOn,
  riddleFor, heroAwake, HERO_AFTER, troopersMade, mixTotal,
} from './craftrecipes.js';
import { icon } from './iconart.js';
import { dayOfWeek } from './logic.js';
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
  ui.bench ||= { tab: 'bench', mix: {}, said: null, squad: 'rangers', give: null, get: null };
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
  const body = b.tab === 'book' ? bookHtml(kid) : b.tab === 'swap' ? swapHtml(kid) : benchHtml(kid);
  return `
    <div class="screen bench" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="bench-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>🔧 Workbench</b><small>${esc(kid.name)}'s bench</small></div>
      </header>
      <nav class="bn-tabs">${tab('bench', 'Bench')}${tab('book', 'Recipe book')}${tab('swap', 'Swap')}</nav>
      ${body}
    </div>`;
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
    <p class="bn-help">Tap a jar to put one on the bench. Tap the bench to take one back. Trying is free: everything goes back in the jars.</p>
    <div class="jar-shelf bn-shelf">${shelfOrder().map((m) => (full && !mix[m.id] && !m.later
    ? `<button class="jar empty" disabled aria-label="${esc(m.name)}: the bench holds ${MAX_KINDS} kinds">${icon(matIcon(m.id))}<b>${leftIn(kid, m.id)}</b><small>${esc(m.name)}</small></button>`
    : jarButton(kid, m, 'bench-add'))).join('')}</div>
    <div class="bn-mat${ids.length ? '' : ' empty'}">${piles || '<span class="bn-empty">The bench is empty</span>'}</div>
    ${b.said ? `<p class="bn-say ${esc(b.said.kind)}" role="status">${esc(b.said.text)}</p>` : ''}
    <div class="bn-buttons">
      <button class="btn huge bn-try" data-action="bench-try" ${mixTotal(mix) ? '' : 'disabled'}>✨ Try</button>
      ${ids.length ? '<button class="btn ghost bn-clear" data-action="bench-clear">Clear</button>' : ''}
    </div>`;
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
    ${b.give && b.get ? `<div class="bn-buttons"><button class="btn huge" data-action="swap-go">Swap ${SWAP_GIVE} ${esc(matById(b.give).name)} for 1 ${esc(matById(b.get).name)}</button></div>` : ''}`;
}

/** The bench opens (the `bench` station): as it was left, unless another kid left it. */
export function enterBench() {
  const b = bench();
  if (b.kid !== ui.kidId) Object.assign(b, { tab: 'bench', mix: {}, squad: 'rangers', give: null, get: null, kid: ui.kidId });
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
    const r = squadRecipes(squadOf(c.dataset.pic)).find((x) => x.id === c.dataset.pic);
    if (!r) continue;
    const shadow = c.dataset.shadow ? getComputedStyle(c).getPropertyValue('--shadow').trim() || '#000000' : null;
    drawPic(c, r, Number(c.dataset.pose) || 0, shadow);
  }
}
const squadOf = (id) => SQUADS.find((s) => id.startsWith(s.id === 'rangers' ? 'ranger-' : `${s.id}-`))?.id || '';

// ---------- what the buttons do ----------

const kidNow = () => kidById(ui.kidId);

/** The pop-up for a thing found: its poses big, with their names. */
function showRecipe(r, fresh) {
  const squad = squadById(r.squad);
  const poses = r.poses.map((p, i) => `<figure class="bn-pose"><canvas class="bn-pic big" data-pic="${esc(r.id)}" data-pose="${i}" width="${PIC_W}" height="${PIC_H}" aria-hidden="true"></canvas><figcaption>${esc(p[1])}</figcaption></figure>`).join('');
  openModal(`
    <h2>${esc(fresh ? `You found the ${r.name}!` : r.name)}</h2>
    <p class="bn-found-line">${fresh ? `A new ${esc(squad.name)} ${r.kind === 'hero' ? 'hero' : 'trooper'} is in your recipe book. Your materials are still in their jars.` : `${esc(r.about || `One of the ${squad.name}.`)}`}</p>
    <div class="bn-poses sq-${esc(squad.id)}" style="--n:${r.poses.length}">${poses}</div>
    <p class="bn-help">Making it for real comes soon: you'll pick a pose and a grown-up will print it.</p>
    <div class="row end"><button class="btn" data-action="modal-close">${fresh ? 'Awesome!' : 'OK'}</button></div>`);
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
    const r = squadRecipes(squadOf(el.dataset.id)).find((x) => x.id === el.dataset.id);
    if (!kid || !r || !hasFound(kid, r.id)) return;
    sounds.tap();
    showRecipe(r, false);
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
};

/** For tests: the bench's state. */
export function benchState() {
  const b = bench();
  return { tab: b.tab, mix: { ...b.mix }, said: b.said, squad: b.squad };
}

