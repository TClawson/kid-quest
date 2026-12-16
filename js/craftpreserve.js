// The nature preserve, Oak Hollow, through the Craft House's back door (the `gate` station,
// crafthouse.js): the kid's colored pages that came to life, living in one painted panel
// (preserveart.js HOLLOW and paintHollow). Looking is always open.
//
// Who lives here (castOf): every page of zone 'oak' alive for the kid (craftalive.js isAlive)
// whose picture this device holds (craftstore.js; one alive on another tablet is left out). A
// walker stands in front of its home's plot and roams about 60 pixels round it; a hopper sits at
// the pond's near edge and roams along it; a percher stands on the stump and stays. A second
// animal of one spot takes another lane. A home page alive here stands colored on its plot
// (craftrig.js homeFrames at HOME_LONG); one not alive is a dashed paper-white ghost of its
// outline; a plot with no page yet shows only its painted sign.
//
// Each animal has its own brain (craftlive.js LiveBrain), stepped by requestAnimationFrame at its
// own rate; the panel is drawn again only when some brain has a new pose, back rows first. The
// loop stops when the screen is left or the page is hidden. Night (nightfx.js shownNight) paints
// the night panel; from 8 PM in Denver until sunrise (bedtime) every animal sleeps except a
// percher (owls are night birds). A tap on an animal pokes it, and once it reacts its portrait
// card opens over the scene: the animal big (craftshow.js playStrip), its name sign, the page's
// fact, the drawn snack and "Alive since ...".
//
// The panel is one canvas at HOLLOW's size, grown by a CSS transform to a whole number of device
// pixels a panel pixel (3 CSS px on a tablet, 2 on a phone, rounded to the device), never
// smoothed; the stage scrolls sideways when it is wider than the screen.

import { ui, kidById, render, today } from './ctx.js';
import { PAGES, pageFor } from './craftpages.js';
import { partMasks, PAPER } from './craftpage.js';
import { CRAFT_LOOK, HOME_LONG } from './craftrules.js';
import { homeFrames } from './craftrig.js';
import { drawLive, fxPixels, LiveBrain } from './craftlive.js';
import { loadArt, heldArt } from './craftstore.js';
import { isAlive, lookFor, extrasOf, sinceLine } from './craftalive.js';
import { livePuppet, playStrip, pixelCanvas, signRgba } from './craftshow.js';
import { spriteRgba } from './pagescan.js';
import { shownNight, isNightAt } from './nightfx.js';
import { sounds } from './fx.js';
import { HOLLOW, paintHollow } from './preserveart.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The line under an empty preserve. */
export const EMPTY_LINE = 'Color a page, then bring it to life at the camera. It will live here!';

// ---------- who lives here, and where ----------

const WALK_DX = [66, 102, -62, 138];      // a walker's places beside its home (clear of a HOME_LONG home), in panel pixels
const ROAM = 60;                          // how far a walker roams either way from where it stands

/**
 * The preserve's cast for a kid: { animals, homes }. pages: the pages there are (PAGES); here(id):
 * does this device hold the kid's picture of that page; H: the panel's geometry (HOLLOW).
 * animals: [{ id, moves, spot, lane, x, y, room, travels }], in page order: x and y where its feet
 * stand (panel pixels), room [left, right] how far it may go from x, travels whether it moves
 * along the ground. spot: the home it stands by, 'pond', 'perch' or 'front' (an unknown way of
 * moving or a home not in the panel), lane: how many stood at that spot before it.
 * homes: [{ id, x, y, look }] for each plot whose page exists: look 'color' (alive here) or
 * 'ghost'; x, y the plot (the home's bottom middle).
 */
export function castOf(kid, pages = PAGES, here = () => true, H = HOLLOW) {
  const oak = pages.filter((p) => p.zone === 'oak');
  const living = (p) => isAlive(kid, p.id) && Boolean(here(p.id));
  const [g0, g1] = H.ground; const [w0, w1] = H.walk;
  const taken = {};
  const animals = [];
  for (const p of oak) {
    if (p.kind !== 'animal' || !living(p)) continue;
    const home = p.moves === 'walk' ? H.homes.find((h) => h.id === p.home) : null;
    const moves = p.moves === 'hop' || p.moves === 'perch' ? p.moves : 'walk';
    const spot = moves === 'hop' ? 'pond' : moves === 'perch' ? 'perch' : home ? home.id : 'front';
    const lane = taken[spot] = (taken[spot] ?? -1) + 1;
    let x; let y; let lo; let hi; let travels = true;
    if (spot === 'pond') {
      const { x0, x1 } = H.pond; const span = Math.max(1, x1 - x0 - 48);
      x = x0 + 24 + ((lane * 36) % span); y = Math.min(g1, H.pond.y + 4 * Math.floor((lane * 36) / span)); lo = x0; hi = x1;
    } else if (spot === 'perch') {
      travels = false;
      if (lane === 0) { x = H.perch.x; y = H.perch.y; } else { x = H.perch.x + (lane % 2 ? 1 : -1) * 26 * Math.ceil(lane / 2); y = g0 + 8; }   // the stump holds one: the next stand beside it
      lo = x; hi = x;
    } else if (home) {
      x = clamp(home.x + WALK_DX[lane % WALK_DX.length], w0, w1); y = clamp(home.y + 4 + 6 * lane, g0, g1);
      lo = Math.max(w0, x - ROAM); hi = Math.min(w1, x + ROAM);
    } else {
      x = clamp(Math.round((w0 + w1) / 2) + (lane % 2 ? 1 : -1) * 40 * Math.ceil(lane / 2), w0, w1); y = g1 - 2 - 4 * (lane % 2);
      lo = w0; hi = w1;
    }
    animals.push({ id: p.id, moves, spot, lane, x, y, room: [lo - x, hi - x], travels });
  }
  const homes = [];
  for (const h of H.homes) {
    const page = oak.find((p) => p.id === h.id && p.kind === 'home');
    if (page) homes.push({ id: h.id, x: h.x, y: h.y, look: living(page) ? 'color' : 'ghost' });
  }
  return { animals, homes };
}

const denverHour = (date) => {
  try { return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', hour: 'numeric', hourCycle: 'h23' }).format(date)); } catch { return date.getHours(); }
};

/** Bedtime in the preserve: from 8 PM in Denver until sunrise. */
export function bedtime(date = new Date()) {
  const h = denverHour(date);
  return h >= 20 || (h < 12 && isNightAt(date));
}

/** Is an animal that moves this way asleep at this moment? At bedtime, all but a percher (an owl is awake at night). */
export const sleeps = (moves, date = new Date()) => moves !== 'perch' && bedtime(date);

/** A brain's seed for a kid's page: the same for the same salt, so a visit can be replayed. */
export function brainSeed(kidId, pageId, salt = 0) {
  let h = 2166136261 ^ salt;
  for (const ch of `${kidId}|${pageId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return 1 + ((h >>> 0) % 99991);
}

// ---------- the pictures ----------

const asking = new Set();
const puppets = new Map();   // kid, page, revision and look to { live, extras, t }
const homeArt = new Map();   // kid, page, revision (or the ghost) to { cv, front, box }

/** Does this device hold the kid's picture of a page? true, null (no) or undefined (being looked for: drawn again once known). */
function artHere(kid, id) {
  const row = heldArt(kid.id, id);
  if (row !== undefined) return row ? true : null;
  const key = `${kid.id}|${id}`;
  if (!asking.has(key)) { asking.add(key); loadArt(kid.id, id).finally(() => { asking.delete(key); if (ui.view === 'preserve') render(); }); }
  return undefined;
}

function puppetOf(kid, id) {
  const row = heldArt(kid.id, id); if (!row) return null;
  const key = `${kid.id}|${id}|${row.rev}|${CRAFT_LOOK}`;
  if (!puppets.has(key)) {
    const t = pageFor(id, row.doc.n); let set = null;
    try { set = { live: livePuppet(lookFor(row.doc, t), t), extras: extrasOf(row.doc), t }; } catch { set = null; }
    puppets.set(key, set);
  }
  return puppets.get(key);
}

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function frameCanvas(f) { const cv = canvasOf(f.w, f.h); cv.getContext('2d').putImageData(new ImageData(f.data, f.w, f.h), 0, 0); return cv; }
/** The opaque box of RGBA frames laid on one another: [x0, y0, x1, y1]. */
function opaqueBox(frames) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -1; let y1 = -1;
  for (const f of frames) for (let j = 3, k = 0; j < f.data.length; j += 4, k += 1) if (f.data[j]) { const x = k % f.w; const y = (k - x) / f.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

/** A home's picture for the panel: colored (from the kept picture) or the dashed ghost of its outline. */
function homeOf(kid, h) {
  const row = h.look === 'color' ? heldArt(kid.id, h.id) : null;
  const key = row ? `${kid.id}|${h.id}|${row.rev}|${CRAFT_LOOK}` : `ghost|${h.id}`;
  if (homeArt.has(key)) return homeArt.get(key);
  let art = null;
  try {
    if (row) {
      const t = pageFor(h.id, row.doc.n); const f = homeFrames(lookFor(row.doc, t), t, HOME_LONG);
      const layers = [f.back, f.front].filter(Boolean);
      art = { cv: f.back && frameCanvas(f.back), front: f.front && frameCanvas(f.front), box: opaqueBox(layers) };
    } else art = ghostOf(pageFor(h.id));
  } catch { art = null; }
  homeArt.set(key, art);
  return art;
}

/** The page's outline at HOME_LONG in dashes of paper white, each with a dark pixel under and right of it so it reads on light and dark ground. */
function ghostOf(t) {
  const m = partMasks(t, HOME_LONG); const { w, h, owner } = m;
  const data = new Uint8ClampedArray(w * h * 4); const [r, g, b] = [1, 3, 5].map((i) => parseInt(PAPER.slice(i, i + 2), 16));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && owner[y * w + x] > 0;
  const dash = (x, y) => inside(x, y) && !((x + y) & 2) && !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = 4 * (y * w + x);
      if (dash(x, y)) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 235; } else if (dash(x - 1, y - 1) || dash(x, y - 1)) { data[i] = 42; data[i + 1] = 32; data[i + 2] = 51; data[i + 3] = 120; }
    }
  }
  const f = { w, h, data }; const box = opaqueBox([{ w, h, data: data.map((v, i) => (i % 4 === 3 ? (owner[i >> 2] ? 255 : 0) : v)) }]);
  return { cv: frameCanvas(f), front: null, box };
}

// ---------- the screen ----------

// on: mounted; cv the panel, bg its painting, front what stands over the animals; animals:
// [{ id, moves, x, y, room, travels, live, brain, out, tile, box, asleep, poke }]; card: the page
// whose portrait is open; pending: a tapped animal whose card opens once it reacts
const S = { on: false, kidId: null, salt: 0, el: null, cv: null, bg: null, front: null, homes: [], animals: [], night: false, raf: 0, last: 0, checked: 0, dirty: true, card: null, pending: null, player: null };
const win = globalThis.window;

/** For tests: what the preserve shows (boxes in panel pixels). */
export function preserveState() {
  return { on: S.on, night: S.night, card: S.card, animals: S.animals.map((a) => ({ id: a.id, x: a.x, y: a.y, act: a.out?.act || null, asleep: a.asleep, box: a.box })) };
}

export function viewPreserve() {
  const kid = kidById(ui.kidId);
  if (!kid) { ui.view = 'kid'; return ''; }
  const cast = castOf(kid, PAGES, (id) => artHere(kid, id) === true);
  const sign = [...cast.animals.map((a) => a.id), ...cast.homes.map((h) => `${h.id}:${h.look}`)].join(',');
  return `
    <div class="screen preserve" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="preserve-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>🌿 Oak Hollow</b><small>${esc(kid.name)}'s nature preserve</small></div>
      </header>
      <div id="craft-preserve" class="pv-stage" data-cast="${esc(sign)}"></div>
      ${cast.animals.length ? '' : `<p class="pv-empty">${esc(EMPTY_LINE)}</p>`}
    </div>`;
}

/** The back door opens: a new visit (new dice for the brains). */
export function enterPreserve() {
  leave();
  S.salt = Math.floor(Math.random() * 1e6);
  render();
  win?.scrollTo(0, 0);
}

export function mountPreserve(root) {
  const el = root.querySelector('#craft-preserve');
  if (!el) { if (S.on) leave(); return; }
  if (el.dataset.live) return;
  el.dataset.live = '1';
  build(el);
}

/** The screen was left: the loop stops and the card closes. */
function leave() {
  stop(); closeCard();
  Object.assign(S, { on: false, el: null, cv: null, animals: [], homes: [], pending: null });
}

function build(el) {
  const kid = kidById(ui.kidId); if (!kid) return;
  stop();
  const keepCard = S.kidId === kid.id ? S.card : null;
  S.card = null;
  Object.assign(S, { on: true, kidId: kid.id, el, dirty: true, pending: null });
  const cast = castOf(kid, PAGES, (id) => Boolean(heldArt(kid.id, id)));
  S.homes = cast.homes.map((h) => ({ ...h, art: homeOf(kid, h) })).filter((h) => h.art);
  const now = new Date();
  S.animals = [];
  for (const a of cast.animals) {
    const set = puppetOf(kid, a.id); if (!set) continue;
    const half = Math.ceil((set.live.geom.w * set.live.k) / 2) + 1;   // its whole body stays in the panel
    a.room = [Math.min(0, Math.max(a.room[0], half - a.x)), Math.max(0, Math.min(a.room[1], HOLLOW.W - half - a.x))];
    S.animals.push({ ...a, live: set.live, brain: new LiveBrain(set.live, brainSeed(kid.id, a.id, S.salt)), out: null, tile: canvasOf(1, 1), box: null, asleep: sleeps(a.moves, now), poke: false });
  }
  const box = document.createElement('div'); box.className = 'pv-box';
  S.cv = canvasOf(HOLLOW.W, HOLLOW.H); S.cv.className = 'pv-canvas';
  S.cv.setAttribute('aria-label', `Oak Hollow: ${S.animals.length ? S.animals.map((a) => pageFor(a.id).name).join(', ') : 'nobody lives here yet'}`);
  box.append(S.cv); el.replaceChildren(box);
  paintBack();
  layout();
  const den = HOLLOW.homes[0];
  el.scrollLeft = Math.max(0, den.x * S.k - el.clientWidth * 0.25);
  S.cv.addEventListener('click', onTap);
  if (keepCard && S.animals.some((a) => a.id === keepCard)) openCard(keepCard);
  start();
}

function paintBack() {
  S.night = shownNight();
  S.bg = canvasOf(HOLLOW.W, HOLLOW.H);
  S.front = paintHollow(S.bg, { night: S.night })?.front || null;
  S.dirty = true;
}

/** The canvas grown to whole device pixels: on a tablet as big as shows the whole panel, from 2 up to 3 CSS px a panel pixel; 2 on a phone, which scrolls. */
function layout() {
  if (!S.cv) return;
  const dpr = win.devicePixelRatio || 1; const box = S.cv.parentElement;
  const least = Math.max(1, Math.round(2 * dpr)); const most = win.innerWidth <= 700 ? least : Math.max(least, Math.round(3 * dpr));
  const room = (box.parentElement?.parentElement?.clientWidth || win.innerWidth) - 6;   // the screen's width, inside the stage's border
  const q = Math.max(least, Math.min(most, Math.floor((room * dpr) / HOLLOW.W)));
  S.k = q / dpr;
  box.style.width = `${Math.ceil(HOLLOW.W * S.k)}px`; box.style.height = `${Math.ceil(HOLLOW.H * S.k)}px`;
  Object.assign(S.cv.style, { width: `${HOLLOW.W}px`, height: `${HOLLOW.H}px`, transform: `scale(${S.k})` });
}
win?.addEventListener('resize', () => { if (S.on) layout(); });
globalThis.document?.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') stop(); else if (S.on && S.cv?.isConnected) start();
});

function start() { if (!S.raf && S.on) { S.last = 0; S.raf = requestAnimationFrame(frame); } }
function stop() { if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }

function frame(t) {
  S.raf = 0;
  if (!S.cv?.isConnected) { leave(); return; }
  const dt = S.last ? Math.min(0.25, (t - S.last) / 1000) : 0; S.last = t;
  if (!S.checked || t - S.checked > 1000 || t < S.checked) {   // the clock: night, bedtime
    S.checked = t; const now = new Date();
    if (shownNight(now) !== S.night) paintBack();
    for (const a of S.animals) a.asleep = sleeps(a.moves, now);
  }
  for (const a of S.animals) {
    const out = a.brain.update(dt, { travels: a.travels, room: a.room, asleep: a.asleep, poke: a.poke });
    a.poke = false;
    if (out.ticks) { a.out = out; S.dirty = true; }
  }
  const p = S.pending;
  if (p) {
    const a = S.animals.find((b) => b.id === p.id); const reacts = a && (a.out?.act === 'happy' || a.out?.act === 'startle');
    if (!a) S.pending = null; else if ((reacts && t - p.at > 350) || t - p.at > 900) { S.pending = null; openCard(a.id); }
  }
  if (S.dirty) draw();
  S.raf = requestAnimationFrame(frame);
}

/** The panel: the painting, then homes and animals back row first, then what stands in front. */
function draw() {
  S.dirty = false;
  const cx = S.cv.getContext('2d'); cx.imageSmoothingEnabled = false;
  cx.drawImage(S.bg, 0, 0);
  const items = [...S.homes.map((h) => ({ y: h.y, z: 0, h })), ...S.animals.map((a) => ({ y: a.y, z: 1, a }))].sort((u, v) => u.y - v.y || u.z - v.z);
  for (const it of items) {
    if (it.h) {
      const { art, x, y } = it.h; const [x0, , x1, y1] = art.box;
      const dx = x - Math.round((x0 + x1) / 2); const dy = y - y1;
      if (art.cv) cx.drawImage(art.cv, dx, dy);
      if (art.front) cx.drawImage(art.front, dx, dy);
      continue;
    }
    const a = it.a; const out = a.out; if (!out) continue;
    const L = a.live; const f = drawLive(L, out.pose);
    if (a.tile.width !== f.w || a.tile.height !== f.h) { a.tile.width = f.w; a.tile.height = f.h; }
    a.tile.getContext('2d').putImageData(new ImageData(f.data, f.w, f.h), 0, 0);
    const fx = a.x + out.x; const top = a.y - out.lift;
    const X = fx - f.anchor[0]; const Y = top - f.anchor[1];
    cx.drawImage(a.tile, X, Y);
    const sp = fxPixels(L, out.pose);   // hearts, z's, a fly, a tongue
    for (let i = 0; i < sp.length; i += 5) { cx.fillStyle = `rgb(${sp[i + 2]},${sp[i + 3]},${sp[i + 4]})`; cx.fillRect(X + sp[i], Y + sp[i + 1], 1, 1); }
    // where a tap finds it: the animal's own size, at least 32 CSS px each way
    const most = Math.ceil(32 / (S.k || 1)); const w = Math.max(most, Math.round(L.geom.w * L.k) + 4); const h = Math.max(most, Math.round(L.geom.h * L.k) + 4);
    a.box = [Math.round(fx - w / 2), top - h + 2, w, h];
  }
  if (S.front) cx.drawImage(S.front, 0, 0);
}

function onTap(e) {
  const r = S.cv.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * HOLLOW.W; const y = ((e.clientY - r.top) / r.height) * HOLLOW.H;
  const hit = [...S.animals].sort((u, v) => v.y - u.y).find((a) => a.box && x >= a.box[0] && x < a.box[0] + a.box[2] && y >= a.box[1] && y < a.box[1] + a.box[3]);
  if (!hit || S.card) return;
  sounds.tap();
  hit.poke = true;
  S.pending = { id: hit.id, at: performance.now() };
}

// ---------- the portrait card ----------

function openCard(id) {
  const kid = kidById(S.kidId); const set = kid && puppetOf(kid, id);
  const screen = S.el?.closest('.screen'); if (!set || !screen) return;
  closeCard();
  S.card = id;
  const page = pageFor(id); const since = sinceLine(kid.craft?.pages?.[id]?.d, today());
  const veil = document.createElement('div'); veil.className = 'pv-veil';
  veil.innerHTML = `
    <div class="card pv-card" role="dialog" aria-label="${esc(page.name)}" data-id="${esc(id)}">
      <button class="btn ghost round pv-x" data-pv="close" aria-label="Close">✕</button>
      <h2 class="pv-name">${esc(page.name)}</h2>
      <div class="pv-portrait"></div>
      <div class="pv-extras">
        ${set.extras.name ? '<div class="cr-px pv-sign"></div>' : ''}
        ${set.extras.snack ? '<figure class="pv-snack"><div class="cr-px"></div><figcaption>Snack</figcaption></figure>' : ''}
      </div>
      ${page.fact ? `<p class="rk-fact pv-fact">${esc(page.fact)}</p>` : ''}
      ${since ? `<p class="rk-since pv-since">${esc(since)}</p>` : ''}
    </div>`;
  veil.addEventListener('click', (e) => { if (e.target === veil || e.target.closest('[data-pv="close"]')) { sounds.tap(); closeCard(); } });
  screen.append(veil);
  const phone = win.innerWidth <= 700;
  const stage = veil.querySelector('.pv-portrait');
  S.player = playStrip(stage, () => set.live, { span: 1.5, stay: true, mid: true, maxH: phone ? 240 : 300, seed: brainSeed(kid.id, id, S.salt + 1) });
  const sign = veil.querySelector('.pv-sign');
  if (sign) { const s = signRgba(set.extras.name); sign.replaceChildren(pixelCanvas(s.rgba, s.w, s.h, 200, 2)); }
  const snack = veil.querySelector('.pv-snack .cr-px'); const sn = set.extras.snack;
  if (snack && sn) snack.replaceChildren(pixelCanvas(spriteRgba(sn, null), sn.w, sn.h, 96, 3, PAPER));
}

function closeCard() {
  S.player?.stop(); S.player = null;
  S.card = null;
  document.querySelectorAll('.pv-veil').forEach((v) => v.remove());
}

/** The buttons of app.js (data-action). */
export const preserveActions = {
  'preserve-back': () => { leave(); ui.view = 'kid'; render(); },
};
