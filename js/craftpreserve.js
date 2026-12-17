// The nature preserve, Oak Hollow, through the Craft House's back door (the `gate` station,
// crafthouse.js): the kid's colored pages that came to life, living in one painted panel
// (preserveart.js HOLLOW and paintHollow). Looking is always open.
//
// Who lives here (castOf): every page of zone 'oak' alive for the kid (craftalive.js isAlive)
// whose picture this device holds (craftstore.js; one alive on another tablet is left out). A
// walker stands in front of its home's plot and roams about 60 pixels round it; a hopper sits on
// the pond's near bank and roams along it; a percher stands on the stump and stays. A second
// animal of one spot takes another lane. A home page alive here stands colored on its plot
// (craftrig.js homeFrames at HOME_LONG); one not alive is a dashed paper-white ghost of its
// outline over a pale fill; a plot with no page yet shows only its painted sign (a tap on it says
// what will grow there). Each animal and home has a soft contact shadow, and at night all of them
// lean toward the night's blue (the owl half as much: it is the one awake).
//
// Under the panel, "who lives here" (preservestrip.js): a tile for each Oak Hollow page and one
// hint line. The visitor of the day (preservevisitor.js): a butterfly by day, fireflies at night.
// Under that, a button for each sibling to visit (preservevisit.js); a visit shows their Oak
// Hollow read-only ("Ben's Oak Hollow", "Back to mine"): their cards open, no tiles, no signs,
// each animal fading in as its picture arrives.
//
// Each animal has its own brain (craftlive.js LiveBrain), stepped by requestAnimationFrame at its
// own rate; the panel is drawn again when a brain has a new pose or the visitor moves. The
// loop stops when the screen is left or the page is hidden. Night (nightfx.js shownNight) paints
// the night panel; from 8 PM in Denver until sunrise (bedtime) every animal sleeps except a
// percher (owls are night birds). A tap on an animal pokes it, and once it reacts its portrait
// card opens over the scene: the animal big on a crop of the painted panel (craftshow.js
// playStrip), its handwritten name tag, the page's fact, the drawn snack and "Alive since ...".
//
// The Hollow's daily life (preservelife.js rules, preservedecor.js art, preserveplay.js games): the
// shared heart row top left (a heart flies to it and pops in when a wish is granted), the kid's
// decorations at their spots (by their feet row among homes and animals; the bird house on the
// oak), today's find glinting at its spot, a wish bubble over the wishing animal (dimmed until
// today's chores are done) and a gift's bundle at its animal's feet. Pat: rubbing today's spot
// (the animal's parts under the finger, from a puppet whose colors are its parts); snack: a toss
// from the tray under the panel (a flick, or a tap aimed at the animal), which it jumps to catch. A
// decoration gift's free spots glow until one is tapped. Hide and seek: the animal dashes behind
// today's three hiding places one after another (preserveplay.js hidePlace: only a bit of it shows,
// the scenery's own painted pixels drawn over the rest, now and then it peeks out a little more);
// a tap on it pops it out, a tap elsewhere asks "Where did it go?", the third find grants the wish.
// "Copy me": the animal shows its trick, a number over each act, then three picture buttons under
// the panel; a wrong tap makes it shake its head and show it again. Under the panel a card holds
// the tray or the trick buttons, "Finds: n of 20" with every find as a silhouette (found ones in
// color) and the eight decorations. Each change is written through the rules and saved (ctx.js
// save); a visit shows only the sibling's heart row and decorations, and saves nothing.
//
// Moving in (preservehome.js): an animal whose home is colored here sleeps at bedtime in its
// doorway, drawn between the home's back and front, and by day about once a minute (seeded) it
// goes and peeks out of the doorway for a few seconds; a tap on the home sends it there (or pops
// it out when it is in). One whose home is a ghost camps beside the ghost the same way, the home's
// outline in a thought bubble. A wild visitor (preservelife.js visitorToday; none while every
// page is on the rack) is a paper-white puppet of its page peeking from behind scenery; once
// today's chores are done a tap meets it (its page is found) and it wanders the rest of the day.
// Visits show moving in and sleeping, with no wishes and no visitor.
//
// The panel is one canvas at HOLLOW's size, grown by a CSS transform to a whole number of device
// pixels a panel pixel (3 CSS px on a tablet, 2 on a phone, rounded to the device), never
// smoothed; the stage scrolls sideways when it is wider than the screen, starting with the first
// animal in the middle, a soft fade at each edge that has more scene.

import { ui, state, kidById, render, save, today } from './ctx.js';
import { PAGES, pageFor } from './craftpages.js';
import { partMasks, PAPER } from './craftpage.js';
import { CRAFT_LOOK, HOME_LONG, LIVE_LONG } from './craftrules.js';
import { homeFrames } from './craftrig.js';
import { drawLive, fxPixels, LiveBrain, ACTS, RATE } from './craftlive.js';
import { loadArt, heldArt } from './craftstore.js';
import { isAlive, lookFor, extrasOf, sinceLine } from './craftalive.js';
import { livePuppet, playStrip, pixelCanvas, signRgba } from './craftshow.js';
import { spriteRgba } from './pagescan.js';
import { shownNight, isNightAt } from './nightfx.js';
import { sounds } from './fx.js';
import { HOLLOW, paintHollow, groundShadow, nightTint, NIGHT_BLUE } from './preserveart.js';
import { stripOf, hintOf, tileLine, tilePicture, opaqueBox } from './preservestrip.js';
import { visitorOf, butterflyAt, paintButterfly, paintFireflies, AWAY } from './preservevisitor.js';
import { visit, endVisit, startVisit, hostOf, visitRow, visitLine } from './preservevisit.js';
import { startWishes, openWish, grantWish, patSpot, findToday, takeFind, FINDS, DECOR, SPOTS, decorById, freeSpots, openGift, rewardsOpen, HEARTS_FOR_GIFT, hideRound, trickSequence, trickLength, TRICKS, friendship, visitorToday, meetVisitor } from './preservelife.js';
import { paintDecor, decorBox, paintDecorSilhouette, VARIANTS, paintFind, paintFindSilhouette, findSize, paintWish, paintWishIcon, paintHearts, paintHeart, paintHeartPop, HEART, paintGift, paintHomeBubble, paintNumber } from './preservedecor.js';
import { partLook, partAt, rubStart, rubMove, STROKES, GRAVITY, arcAt, aimAt, flickSpeed, NEAR, CATCH, within, bonks, bounceOff, shrinkSprite, hidePlace, hideOut, hideFrame, PEEK_MORE, copyTap } from './preserveplay.js';
import { doorFrame, doorPlace, homeOutline, paperLook } from './preservehome.js';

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
      x = x0 + 24 + ((lane * 36) % span); y = Math.min(g1, (H.pond.feet ?? H.pond.y) + 4 * Math.floor((lane * 36) / span)); lo = x0; hi = x1;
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
      art = { cv: f.back && frameCanvas(f.back), front: f.front && frameCanvas(f.front), box: opaqueBox(layers), door: f.door };
    } else art = ghostOf(pageFor(h.id));
  } catch { art = null; }
  homeArt.set(key, art);
  return art;
}

/** The page's shape at HOME_LONG: a pale paper-white fill, its outline in dashes of paper white, each with a dark pixel under it so it reads on light and dark ground. */
function ghostOf(t) {
  const m = partMasks(t, HOME_LONG); const { w, h, owner } = m;
  const data = new Uint8ClampedArray(w * h * 4); const [r, g, b] = [1, 3, 5].map((i) => parseInt(PAPER.slice(i, i + 2), 16));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && owner[y * w + x] > 0;
  const dash = (x, y) => inside(x, y) && !((x + y) & 2) && !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = 4 * (y * w + x);
      if (dash(x, y)) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 235; } else if (dash(x - 1, y - 1) || dash(x, y - 1)) { data[i] = 42; data[i + 1] = 32; data[i + 2] = 51; data[i + 3] = 120; } else if (inside(x, y)) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 77; }
    }
  }
  const f = { w, h, data }; const box = opaqueBox([{ w, h, data: data.map((v, i) => (i % 4 === 3 ? (owner[i >> 2] ? 255 : 0) : v)) }]);
  return { cv: frameCanvas(f), front: null, box, door: doorFrame(t, HOME_LONG, true) };
}

// ---------- the screen ----------

// on: mounted; cv the panel, bg its painting, front what stands over the animals; animals:
// [{ id, moves, spot, lane, x, y, room, travels, live, brain, out, tile, box, foot, asleep, poke }];
// card: the page whose portrait is open; pending: a tapped animal whose card opens once it reacts;
// visitor: today's (visitorOf), vt its clock in seconds, vpos where the butterfly is drawn, gone
// { at, from } when it was shooed; hint: the hint line, said a passing line it shows until saidUntil;
// wild: today's wild visitor (preservelife.js visitorToday) as an animal of its own, paper white.
// An animal (and the wild visitor) may also have: place [x, y] where its feet are while the screen
// moves it (in place of its own spot and the brain's steps), face (1 or -1) the way it faces then,
// trip a move under way (goTo), hideAt the hiding place it is behind (drawn through hideFrame) and
// peek the box of what shows of it, inHome the home it is drawn inside of (between the home's back
// and front), bubble a home's outline it dreams of, home its home (homeLifeOf), later a timer.
const S = { on: false, kidId: null, salt: 0, el: null, cv: null, bg: null, front: null, homes: [], animals: [], night: false, raf: 0, last: 0, checked: 0, dirty: true, card: null, pending: null, player: null, visitor: null, vt: 0, vq: -1, vpos: null, gone: null, hint: null, said: '', saidUntil: 0, bubbleT: 0, seen: { n: -1, ids: new Set() }, wild: null };
const win = globalThis.window;

/** For tests: what the preserve shows (boxes in panel pixels). */
export function preserveState() {
  const one = (a) => ({ id: a.id, x: a.x, y: a.y, act: a.out?.act || null, asleep: a.asleep, box: a.box, place: a.place ? [...a.place] : null, inHome: a.inHome || null, hidden: a.hideAt?.id || null, peek: a.peek || a.peekLast || null, bubble: Boolean(a.bubble), home: a.home ? { id: a.home.id, color: a.home.color, at: a.home.at, visit: a.home.visit, bed: a.home.bed } : null });
  return { on: S.on, visit: visit.id, status: visit.status, night: S.night, card: S.card, butterfly: S.vpos, animals: S.animals.map(one), wild: S.wild ? { ...one(S.wild), met: !S.wild.hideAt } : null, life: lifeState() };
}

/** The kid whose Oak Hollow shows: the one visited, or the kid's own. */
const shownKid = () => (visit.id ? hostOf(visit.id) : kidById(ui.kidId));
const kidOf = (id) => kidById(id) || hostOf(id);
const FADE = 700;   // ms an animal arriving on a visit takes to fade in

const hintNow = (animals, homes, now, night, away = false) => hintOf({ animals: animals.length, perch: animals.filter((a) => a.moves === 'perch').length, den: homes.some((h) => h.id === 'oak-den' && h.look === 'color'), bed: bedtime(now), night, visit: away });

export function viewPreserve() {
  if (visit.id && !hostOf(visit.id)) endVisit();
  const kid = shownKid();
  if (!kid) { ui.view = 'kid'; return ''; }
  const away = Boolean(visit.id);
  const here = (id) => artHere(kid, id) === true;
  const cast = castOf(kid, PAGES, here); const strip = stripOf(kid, PAGES, here);
  const sign = [...cast.animals.map((a) => a.id), ...cast.homes.map((h) => `${h.id}:${h.look}`)].join(',');
  const tile = (t) => `<button class="pv-tile${t.alive ? ' on' : ''}" data-pv-tile="${esc(t.id)}"${t.away ? ' data-away="1"' : ''} aria-label="${esc(pageFor(t.id).name)}${t.alive ? '' : ': not alive yet'}"></button>`;
  const hint = away && visit.status !== 'here' ? visitLine(kid, visit.status) : hintNow(cast.animals, cast.homes, new Date(), shownNight(), away);
  return `
    <div class="screen preserve${away ? ' visiting' : ''}" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="preserve-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>🌿 ${away ? `${esc(kid.name)}'s Oak Hollow` : 'Oak Hollow'}</b><small>${away ? 'Visiting' : `${esc(kid.name)}'s nature preserve`}</small></div>
        ${away ? '<button class="btn pv-home" data-action="preserve-home">Back to mine</button>' : ''}
      </header>
      <div class="pv-wrap"><div id="craft-preserve" class="pv-stage" data-cast="${esc(sign)}" data-visit="${esc(away ? `${kid.id}:${visit.status}` : '')}"></div></div>
      ${cast.animals.length || away ? '' : `<p class="pv-empty">${esc(EMPTY_LINE)}</p>`}
      ${away ? '' : '<section class="card pv-life" aria-label="Wishes and finds"><div class="pv-tray-slot"></div><p class="pv-finds-t"></p><div class="pv-finds"></div><p class="pv-set-t">Decorations</p><div class="pv-set"></div></section>'}
      <section class="pv-who" aria-label="Who lives here">
        <p class="pv-count">${esc(strip.line)}</p>
        ${away ? '' : `<div class="pv-tiles">${strip.tiles.map(tile).join('')}</div>`}
        <p class="pv-hint" aria-live="polite">${esc(hint)}</p>
      </section>
      ${away ? '' : visitRow(kid)}
    </div>`;
}

/** The back door opens: a new visit (new dice for the brains). */
export function enterPreserve() {
  leave(); endVisit();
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
  stop(); closeCard(); clearTimeout(S.bubbleT); dropDrag();
  Object.assign(S, { on: false, el: null, cv: null, animals: [], homes: [], pending: null, hint: null, said: '', wild: null });
}

/** Half the width an animal's feet take on the ground (the rows just over its feet row), from a frame. */
function footOf(f) {
  let lo = Infinity; let hi = -1;
  for (let y = Math.max(0, f.anchor[1] - 3); y <= Math.min(f.h - 1, f.anchor[1]); y += 1) for (let x = 0; x < f.w; x += 1) if (f.data[4 * (y * f.w + x) + 3]) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  return hi < 0 ? 8 : Math.max(6, (hi - lo + 1) / 2 + 2);
}

function build(el) {
  const kid = shownKid(); if (!kid) return;
  stop();
  const keepCard = S.kidId === kid.id ? S.card : null;
  S.card = null;
  Object.assign(S, { on: true, kidId: kid.id, el, dirty: true, pending: null, visitor: visitorOf(kid.id, today()), gone: null, vpos: null });
  const cast = castOf(kid, PAGES, (id) => Boolean(heldArt(kid.id, id)));
  S.homes = cast.homes.map((h) => ({ ...h, art: homeOf(kid, h) })).filter((h) => h.art);
  const now = new Date(); const t0 = performance.now();
  if (S.seen.n !== (visit.id ? visit.n : -1)) S.seen = { n: visit.id ? visit.n : -1, ids: new Set() };
  S.animals = [];
  for (const a of cast.animals) {
    const set = puppetOf(kid, a.id); if (!set) continue;
    const half = Math.ceil((set.live.geom.w * set.live.k) / 2) + 1;   // its whole body stays in the panel
    a.room = [Math.min(0, Math.max(a.room[0], half - a.x)), Math.max(0, Math.min(a.room[1], HOLLOW.W - half - a.x))];
    S.animals.push({ ...a, t: set.t, set, live: set.live, brain: new LiveBrain(set.live, brainSeed(kid.id, a.id, S.salt)), out: null, tile: canvasOf(1, 1), box: null, foot: footOf(drawLive(set.live)), asleep: sleeps(a.moves, now), poke: false, born: visit.id && !S.seen.ids.has(a.id) ? t0 : 0 });
    if (visit.id) S.seen.ids.add(a.id);
  }
  const box = document.createElement('div'); box.className = 'pv-box';
  S.cv = canvasOf(HOLLOW.W, HOLLOW.H); S.cv.className = 'pv-canvas';
  S.cv.setAttribute('aria-label', `Oak Hollow: ${S.animals.length ? S.animals.map((a) => pageFor(a.id).name).join(', ') : 'nobody lives here yet'}`);
  box.append(S.cv); el.replaceChildren(box);
  paintBack();
  layout();
  const first = S.animals[0];   // a phone starts with the first animal in the middle (the den's plot when nobody lives here)
  el.scrollLeft = Math.max(0, first ? first.x * S.k - el.clientWidth / 2 : HOLLOW.homes[0].x * S.k - el.clientWidth * 0.25);
  el.addEventListener('scroll', edges, { passive: true });
  edges();
  S.cv.addEventListener('click', onTap);
  S.cv.addEventListener('pointerdown', onDown);
  S.cv.addEventListener('pointermove', onRub);
  S.cv.addEventListener('pointerup', onUp);
  S.cv.addEventListener('pointercancel', onUp);
  for (const a of S.animals) a.home = homeLifeOf(kid, a);
  fillStrip(kid);
  lifeStart(kid);
  wildStart(kid);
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
  const room = (S.el?.closest('.screen')?.clientWidth || win.innerWidth) - 6;   // the screen's width, inside the stage's border
  const q = Math.max(least, Math.min(most, Math.floor((room * dpr) / HOLLOW.W)));
  S.k = q / dpr;
  box.style.width = `${Math.ceil(HOLLOW.W * S.k)}px`; box.style.height = `${Math.ceil(HOLLOW.H * S.k)}px`;
  Object.assign(S.cv.style, { width: `${HOLLOW.W}px`, height: `${HOLLOW.H}px`, transform: `scale(${S.k})` });
}
/** A soft fade on each edge of the stage that has more scene past it. */
function edges() {
  const el = S.el; const wrap = el?.parentElement; if (!wrap) return;
  wrap.classList.toggle('fade-l', el.scrollLeft > 2);
  wrap.classList.toggle('fade-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
}
win?.addEventListener('resize', () => { if (S.on) { layout(); edges(); } });
globalThis.document?.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') stop(); else if (S.on && S.cv?.isConnected) start();
});

function start() { if (!S.raf && S.on) { S.last = 0; S.raf = requestAnimationFrame(frame); } }
function stop() { if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }

function frame(t) {
  S.raf = 0;
  if (!S.cv?.isConnected) { leave(); return; }
  const dt = S.last ? Math.min(0.25, (t - S.last) / 1000) : 0; S.last = t;
  if (!S.checked || t - S.checked > 1000 || t < S.checked) {   // the clock: night, bedtime, the hint
    S.checked = t; const now = new Date();
    if (shownNight(now) !== S.night) paintBack();
    for (const a of S.animals) a.asleep = sleeps(a.moves, now);
    showHint(now);
  }
  if (S.wild && S.wild.asleep !== sleeps(S.wild.moves) && S.checked === t) S.wild.asleep = sleeps(S.wild.moves);
  const now = performance.now();
  for (const a of everyone()) {
    if (a.later && now >= a.later.at) { const fn = a.later.fn; a.later = null; fn(); }
    if (a.trip) tripStep(a, now);
    homeTick(a, now);
    peekStep(a, now);
    const out = a.brain.update(dt, { travels: a.travels && !a.held && !a.place, room: a.room, asleep: a.asleep, poke: a.poke, want: a.want, now: Boolean(a.want) });
    a.poke = false; a.want = null;
    if (out.ticks) { a.out = out; S.dirty = true; }
    if (a.born && t - a.born < FADE + 50) S.dirty = true;
  }
  const q = Math.floor(t / 83);   // the visitor moves 12 times a second
  if (q !== S.vq) { S.vq = q; S.vt = t / 1000; S.dirty = true; }
  const p = S.pending;
  if (p) {
    const a = S.animals.find((b) => b.id === p.id); const reacts = a && (a.out?.act === 'happy' || a.out?.act === 'startle');
    if (!a) S.pending = null; else if ((reacts && t - p.at > 350) || t - p.at > 900) { S.pending = null; openCard(a.id); }
  }
  lifeFrame();
  if (S.dirty) draw();
  S.raf = requestAnimationFrame(frame);
}

/** A home's canvases as drawn now: at night leaned toward the night's blue (made once). */
function looks(art) {
  if (!S.night) return art;
  const dim = (cv) => cv && frameCanvas({ w: cv.width, h: cv.height, data: nightTint(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data) });
  art.dark ||= { cv: dim(art.cv), front: dim(art.front) };
  return art.dark;
}
const lean = (v, c, k) => Math.round(v + (NIGHT_BLUE[c] - v) * k);

/** The panel: the painting, then homes and animals back row first (each on its shadow), the butterfly, what stands in front, then fireflies. */
function draw() {
  S.dirty = false; S.vpos = null;
  const cx = S.cv.getContext('2d'); cx.imageSmoothingEnabled = false;
  cx.drawImage(S.bg, 0, 0);
  const put = (x, y, c) => { cx.fillStyle = c; cx.fillRect(x, y, 1, 1); };
  if (S.gone && S.vt - S.gone.at > AWAY + 3) S.gone = null;
  const fly = S.night || !S.visitor ? null : butterflyAt(S.visitor, S.vt, S.gone);
  for (const d of life.decor) if (d.on === 'tree') decorAt(cx, put, d);   // on the old oak, behind all
  const things = [...life.decor.filter((d) => d.on !== 'tree').map((d) => ({ y: d.y, z: 0, d })), ...(life.find ? [{ y: life.find.y, z: 2, find: life.find }] : []), ...(life.gift ? [{ y: life.gift.y, z: 2, gift: life.gift }] : [])];
  const items = [...S.homes.map((h) => ({ y: h.y, z: 0, h })), ...everyone().filter((a) => !a.inHome).map((a) => ({ y: where(a)[1], z: 1, a })), ...things].sort((u, v) => u.y - v.y || u.z - v.z);
  for (const it of items) {
    if (it.d) { decorAt(cx, put, it.d); continue; }
    if (it.find) { const { h } = findSize(it.find.id); paintFind(put, it.find.id, [it.find.x, Math.min(HOLLOW.H - 2, it.find.y + (h >> 1))], { night: S.night, t: S.vt }); continue; }
    if (it.gift) { paintGift(put, [it.gift.x, it.gift.y], { night: S.night, t: S.vt }); continue; }
    if (it.h) {
      const { x, y } = it.h; const [x0, , x1, y1] = it.h.art.box; const art = looks(it.h.art);
      const dx = x - Math.round((x0 + x1) / 2); const dy = y - y1;
      groundShadow(put, S.night, x, y, Math.max(8, (x1 - x0 + 1) * 0.45), 2.6);
      if (art.cv) cx.drawImage(art.cv, dx, dy);
      for (const a of everyone()) if (a.inHome === it.h.id) drawAnimal(cx, put, a);   // in its doorway: between the home's back and front
      if (art.front) cx.drawImage(art.front, dx, dy);
      continue;
    }
    drawAnimal(cx, put, it.a);
  }
  if (fly) { paintButterfly(put, S.visitor, fly, S.vt, Boolean(S.gone)); S.vpos = fly.map(Math.round); }   // in the air, over all
  if (S.front) cx.drawImage(S.front, 0, 0);
  drawLife(cx, put);
  if (S.night && S.visitor) paintFireflies(put, S.visitor, S.vt);
}

/** An animal on its shadow (none in a doorway or behind scenery), and where a tap finds it. */
function drawAnimal(cx, put, a) {
  const out = a.out; if (!out) return;
  const L = a.live; const pose = a.face ? { ...out.pose, flip: a.face < 0 } : out.pose;
  const f = drawLive(L, pose); const dim = S.night ? (a.moves === 'perch' ? 0.09 : 0.18) : 0;
  const [fx, fy] = where(a); const top = fy - out.lift;
  cx.globalAlpha = a.born ? clamp((performance.now() - a.born) / FADE, 0, 1) : 1;   // arriving on a visit: it fades in
  const s = clamp(1 - out.lift / 30, 0.35, 1); const rx = a.spot === 'perch' && !a.lane && !a.place ? Math.min(a.foot, HOLLOW.perch.w / 2 + 1) : a.foot;
  if (!a.hideAt && !a.inHome) groundShadow(put, S.night, fx, fy, Math.max(3, rx * s), 2.2 * s, 0.24 * s);   // on the ground under it, smaller and fainter in the air
  if (a.tile.width !== f.w || a.tile.height !== f.h) { a.tile.width = f.w; a.tile.height = f.h; }
  const X = fx - f.anchor[0]; const Y = top - f.anchor[1]; a.at = { X, Y, fx, top };
  let data = dim ? nightTint(f.data, dim) : f.data; a.peek = null;
  if (a.hideAt) { const hid = hideFrame({ w: f.w, h: f.h, data }, X, Y, a.hideAt, S.night); data = hid.data; a.peek = hid.box; if (hid.box) a.peekLast = hid.box; } else a.peekLast = null;   // behind scenery: its own painted pixels over it (peekLast: what showed last, still tappable while a pose ducks it)
  a.tile.getContext('2d').putImageData(new ImageData(data, f.w, f.h), 0, 0);
  cx.drawImage(a.tile, X, Y);
  if (!a.hideAt) {
    const sp = fxPixels(L, pose);   // hearts, z's, a fly, a tongue
    for (let i = 0; i < sp.length; i += 5) put(X + sp[i], Y + sp[i + 1], `rgb(${lean(sp[i + 2], 0, dim)},${lean(sp[i + 3], 1, dim)},${lean(sp[i + 4], 2, dim)})`);
  }
  cx.globalAlpha = 1;
  // where a tap finds it: the animal's own size, at least 32 CSS px each way (hidden: only what shows of it, the hide game's own tap)
  const most = Math.ceil(32 / (S.k || 1)); const w = Math.max(most, Math.round(L.geom.w * L.k) + 4); const h = Math.max(most, Math.round(L.geom.h * L.k) + 4);
  a.box = a.hideAt ? null : [Math.round(fx - w / 2), top - h + 2, w, h];
}

/** Is panel pixel (x, y) on what shows of a hiding animal (at least 32 CSS px each way)? */
function onPeek(a, x, y) {
  const b = a?.peek || a?.peekLast; if (!b) return false;
  const reach = Math.max(6, 16 / (S.k || 1));
  return Math.abs(x - (b[0] + b[2]) / 2) <= Math.max(reach, (b[2] - b[0]) / 2 + 3) && Math.abs(y - (b[1] + b[3]) / 2) <= Math.max(reach, (b[3] - b[1]) / 2 + 3);
}

function onTap(e) {
  if (S.card) return;
  const r = S.cv.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * HOLLOW.W; const y = ((e.clientY - r.top) / r.height) * HOLLOW.H;
  if (S.rubbed && performance.now() - S.rubbed < 400) { S.rubbed = 0; return; }   // the end of a rub, not a tap
  const hid = life.hide?.a;
  if (hid?.hideAt) { if (onPeek(hid, x, y)) hideFound(); else { sounds.tap(); say('Where did it go?', 2500); } return; }   // hide and seek: every tap looks for it
  if (S.wild?.hideAt && onPeek(S.wild, x, y)) { tapWild(); return; }
  if (life.own && lifeTap(x, y, true)) return;
  const hit = [...S.animals].sort((u, v) => v.y - u.y).find((a) => a.box && x >= a.box[0] && x < a.box[0] + a.box[2] && y >= a.box[1] && y < a.box[1] + a.box[3]);
  if (!hit && life.own && lifeTap(x, y, false)) return;
  if (hit) { sounds.tap(); hit.poke = true; S.pending = { id: hit.id, at: performance.now() }; return; }
  if (S.wild?.box && !S.wild.hideAt && x >= S.wild.box[0] && x < S.wild.box[0] + S.wild.box[2] && y >= S.wild.box[1] && y < S.wild.box[1] + S.wild.box[3]) { sounds.tap(); S.wild.poke = true; return; }
  const home = S.homes.find((h) => h.look === 'color' && onHome(h, x, y));
  if (home && tapHome(home)) return;
  const reach = Math.max(6, 16 / (S.k || 1)); const f = S.vpos;   // at least 32 CSS px each way
  if (f && !S.gone && Math.abs(x - f[0]) <= reach && Math.abs(y - f[1]) <= reach) { sounds.tap(); S.gone = { at: S.vt, from: f }; return; }
  if (visit.id) return;   // a visit: no sign bubbles
  for (const [id, s] of Object.entries(HOLLOW.signs)) {
    if (Math.abs(x - s.x) > Math.max(8, reach) || Math.abs(y - (s.y - 10)) > Math.max(11, reach)) continue;
    if (!S.homes.some((h) => h.id === id && h.look === 'color')) { sounds.tap(); bubble(id, s); }
    return;
  }
}

/** A bubble over a sign post for 2 seconds: what will grow on its plot. */
function bubble(id, s) {
  const box = S.cv?.parentElement; if (!box) return;
  box.querySelector('.pv-bubble')?.remove(); clearTimeout(S.bubbleT);
  const b = document.createElement('p'); b.className = 'pv-bubble'; b.dataset.sign = id; b.setAttribute('role', 'status');
  b.textContent = id === 'oak-den' ? 'Color the den page to bring the den here.' : 'A home will grow here.';
  box.append(b);
  b.style.left = `${clamp(s.x * S.k - b.offsetWidth / 2, 4, box.offsetWidth - b.offsetWidth - 4)}px`;
  b.style.top = `${Math.max(4, (s.y - 21) * S.k - b.offsetHeight)}px`;
  S.bubbleT = setTimeout(() => b.remove(), 2000);
}


// ---------- going places: home, hiding, a wild visitor ----------

/** The animals in the panel and today's wild visitor. */
const everyone = () => (S.wild ? [...S.animals, S.wild] : S.animals);
/** Where an animal's feet are now: where the screen put it, or its spot and the brain's steps. */
const where = (a) => a.place || [a.x + (a.out?.x || 0), a.y];
const TRAVEL = { walk: 'trot', hop: 'hop', perch: 'flap' };   // the act an animal goes places with

/**
 * The animal goes to `to` ([x, y], its feet) at `speed` panel pixels a second (doing its TRAVEL act
 * on the spot while the screen moves it), then then() runs. It faces the way it goes, or `face`
 * (1 or -1: it slips there facing that way, quietly).
 */
function goTo(a, to, then = null, { speed = 90, face = 0 } = {}) {
  const from = where(a); const dx = to[0] - from[0];
  a.place = [...from]; a.face = face || (Math.abs(dx) > 1 ? Math.sign(dx) : a.face || a.out?.facing || 1);
  a.trip = { from, to: [Math.round(to[0]), Math.round(to[1])], at: performance.now(), dur: Math.max(200, (Math.hypot(dx, to[1] - from[1]) / speed) * 1000), then, quiet: Boolean(face) };
}
function tripStep(a, now) {
  const T = a.trip; const u = clamp((now - T.at) / T.dur, 0, 1);
  a.place = [Math.round(T.from[0] + (T.to[0] - T.from[0]) * u), Math.round(T.from[1] + (T.to[1] - T.from[1]) * u)];
  S.dirty = true;
  if (u < 1) { if (!T.quiet && !a.asleep && a.out?.act !== TRAVEL[a.moves]) a.want = TRAVEL[a.moves] || 'trot'; return; }
  a.trip = null;
  if (!T.quiet && !a.asleep) a.want = 'idle';
  T.then?.();
}
/** Back to its own spot; then the screen lets go of it. */
function goBack(a, then = null) {
  const home = [a.x + (a.out?.x || 0), a.y];
  goTo(a, home, () => { Object.assign(a, { place: null, face: 0, inHome: null, bubble: null, hideAt: null }); then?.(); });
}
const later = (a, ms, fn) => { a.later = { at: performance.now() + ms, fn }; };

/** A seeded random source for an animal's day visits home. */
function dice(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const VISIT_EVERY = [40000, 80000];   // ms between visits home by day: about once a minute
const VISIT_STAY = [3000, 5500];      // ms it stays

/**
 * An animal's home life, when its page's home stands in the panel: { id, color (the home is alive
 * here: it has moved in), at [x, y] its doorway (or, by a ghost, its camp beside it), face, outline
 * (the home's outline for its thought bubble by a ghost), next (ms: its next visit by day), visit
 * (null, 'going', 'there', 'out'), bed (asleep there) }. Null when its home is not in the panel.
 */
function homeLifeOf(kid, a) {
  const h = S.homes.find((x) => x.id === pageFor(a.id).home); if (!h) return null;
  const roll = dice(brainSeed(kid.id, a.id, S.salt + 3)); const half = Math.ceil((a.live.geom.w * a.live.k) / 2);
  const gap = () => VISIT_EVERY[0] + roll() * (VISIT_EVERY[1] - VISIT_EVERY[0]);
  const base = { id: h.id, roll, gap, next: performance.now() + gap(), visit: null, bed: false };
  if (h.look === 'color' && h.art.door) {
    const [x, y] = doorPlace(h, h.art.box, h.art.door);
    return { ...base, color: true, at: [x, y], face: Math.sign(a.x - x) || 1 };
  }
  const [x0, , x1] = h.art.box; const right = h.x + Math.ceil((x1 - x0) / 2);   // camping just right of the ghost
  let outline = null; try { outline = homeOutline(pageFor(h.id)); } catch { outline = null; }
  return { ...base, color: false, at: [clamp(right + half - 6, half, HOLLOW.W - half), clamp(h.y + 3, HOLLOW.ground[0], HOLLOW.ground[1])], face: -1, outline };
}
/** Is the animal in a wish game, or wished on and the kid can play it now? It stays put then. */
const playing = (a) => life.hide?.a === a || life.trick?.a === a || (life.open && life.wish?.a === a) || S.card === a.id || a.held;

/** Each frame: bedtime in its doorway (or beside its home's ghost), and by day now and then a visit home. */
function homeTick(a, now) {
  const H = a.home; if (!H || a.trip) return;
  if (a.asleep) {
    if (H.bed || H.visit === 'out' || life.hide?.a === a) return;
    Object.assign(a, { place: [...H.at], face: H.face, inHome: H.color ? H.id : null, bubble: H.color ? null : H.outline });
    H.bed = true; H.visit = null; S.dirty = true;
    return;
  }
  if (H.bed) { H.bed = false; a.bubble = null; H.visit = 'back'; goBack(a, () => { H.visit = null; H.next = performance.now() + H.gap(); }); return; }   // morning
  if (H.visit === 'there' && now > H.until) { H.visit = 'back'; a.bubble = null; goBack(a, () => { H.visit = null; H.next = performance.now() + H.gap(); }); return; }
  if (!H.visit && now > H.next && !playing(a)) homeVisit(a);
}
/** It goes home: into its doorway to peek out a few seconds, or to sit by its home's ghost with the home in a thought bubble. */
function homeVisit(a) {
  const H = a.home; H.visit = 'going';
  if (H.color) a.inHome = H.id;
  goTo(a, H.at, () => {
    H.visit = 'there'; H.until = performance.now() + VISIT_STAY[0] + H.roll() * (VISIT_STAY[1] - VISIT_STAY[0]); a.face = H.face;
    if (!H.color) { a.bubble = H.outline; a.want = a.moves === 'walk' ? 'sit' : 'idle'; }
  });
}
/** Is panel pixel (x, y) on a home's picture? */
function onHome(h, x, y) {
  const [x0, y0, x1, y1] = h.art.box; const dx = h.x - Math.round((x0 + x1) / 2); const dy = h.y - y1;
  return x >= x0 + dx && x <= x1 + dx && y >= y0 + dy && y <= y1 + dy;
}
/** A colored home tapped: an animal that lives there runs to its door and peeks out, or pops out when it is in. */
function tapHome(h) {
  const a = S.animals.find((b) => b.home?.id === h.id && b.home.color && life.hide?.a !== b && life.trick?.a !== b); if (!a) return false;
  const H = a.home; sounds.tap();
  if (H.bed || H.visit === 'there') {
    H.visit = 'out'; a.inHome = h.id;
    goTo(a, [H.at[0], Math.min(HOLLOW.ground[1], H.at[1] + 8)], () => {
      a.inHome = null; a.poke = a.asleep; if (!a.asleep) a.want = 'happy';
      later(a, 1800, () => {
        if (a.asleep) { H.bed = false; H.visit = null; a.inHome = h.id; goTo(a, H.at, () => { a.face = H.face; }); return; }   // back in to sleep
        H.bed = false; H.visit = 'back'; goBack(a, () => { H.visit = null; H.next = performance.now() + H.gap(); });
      });
    }, { speed: 60 });
  } else if (!H.visit && !a.trip) homeVisit(a);
  return true;
}

/** Peeking out a little more now and then while it hides, and back. */
function peekStep(a, now) {
  if (!a.hideAt || a.trip || !a.peekAt || now < a.peekAt) { if (a.hideAt && !a.trip && !a.asleep && a.out?.act !== 'idle' && a.out?.act !== 'happy') a.want = 'idle'; return; }
  a.more = a.more ? 0 : PEEK_MORE;
  const p = hidePlace(a.hideAt, a.size, a.more);
  goTo(a, [p.x, p.y], null, { speed: 25, face: p.face });
  a.peekAt = now + (a.more ? 900 : 1800 + Math.random() * 2600);
}
/** It ducks behind a hiding place: to the place beside it, then in behind it, facing the way it peeks. */
function hideAt(a, spot, then = null) {
  const out = hideOut(spot, a.size); const p = hidePlace(spot, a.size);
  Object.assign(a, { inHome: null, bubble: null, peekAt: 0, more: 0 });
  goTo(a, [out.x, out.y], () => {
    a.hideAt = spot;
    goTo(a, [p.x, p.y], () => { a.peekAt = performance.now() + 1200 + Math.random() * 2000; then?.(); }, { speed: 55, face: p.face });
  }, { speed: 120 });
}
/** It pops out beside its hiding place, then then() runs. */
function popOut(a, then) {
  const out = hideOut(a.hideAt, a.size); a.peekAt = 0; a.popping = true;
  goTo(a, [out.x, out.y], () => { a.hideAt = null; a.popping = false; then(); }, { speed: 90, face: a.face || 1 });
}

// ---------- hide and seek ----------

/** The hide wish begins: the animal dashes to the first of today's three hiding places. */
function hideStart() {
  const w = life.wish; const kid = kidById(S.kidId); if (!w || !kid) return;
  const a = w.a; a.size = pageFor(a.id).size;
  if (a.home?.visit) { a.home.visit = null; a.inHome = null; a.bubble = null; }
  life.hide = { a, spots: hideRound(kid.id, a.id, life.day, a.size), i: 0, found: 0 };
  hideAt(a, life.hide.spots[0]);
  say(`Hide and seek! Find the ${nameOf(a.id)}.`, 5000);
}
/** Found: it pops out happy, then dashes to the next place; the third time grants the wish. */
function hideFound() {
  const H = life.hide; const a = H.a; if (!a.hideAt || a.popping) return;
  sounds.tap(); H.found += 1;
  const last = H.found >= 3;
  say(last ? `You found the ${nameOf(a.id)} three times!` : `Found it! ${3 - H.found} more to go.`, 3000);
  popOut(a, () => {
    a.want = 'happy';
    if (last) { life.hide = null; grant(); later(a, 1500, () => goBack(a)); return; }
    later(a, 1300, () => { H.i += 1; hideAt(a, H.spots[H.i]); });
  });
}

// ---------- "copy me" ----------

const TRICK_WORDS = { pounce: 'Pounce', sit: 'Sit', shake: 'Shake', leap: 'Leap', croak: 'Croak', flycatch: 'Catch a fly', flap: 'Flap', swivel: 'Swivel', wink: 'Wink' };

/** The trick wish begins: the animal shows its sequence, one act after another, a number over each. */
function trickStart() {
  const w = life.wish; const kid = kidById(S.kidId); if (!w || !kid) return;
  const a = w.a;
  if (a.home?.visit) { a.home.visit = null; a.inHome = null; a.bubble = null; if (a.place) goBack(a); }
  life.trick = { a, seq: trickSequence(kid.id, a.id, life.day, a.moves, trickLength(friendship(kid, a.id))), phase: 'show', i: 0, done: 0, seen: false, gap: performance.now() + 600 };
  a.held = true;
  say(`Watch the ${nameOf(a.id)}'s trick, then copy it!`, 5000);
  fillTrick();
}
/** Each frame of a trick: the next act of the show, and the head shake after a wrong tap. */
function trickStep(now) {
  const T = life.trick; if (!T) return; const a = T.a; const act = a.out?.act;
  const calm = () => { if (act && act !== 'idle' && !T.seq.includes(act) && act !== 'happy' && act !== 'no') a.want = 'idle'; };
  if (T.phase === 'show') {
    if (T.gap) { if (now >= T.gap) { T.gap = 0; T.seen = false; a.want = T.seq[T.i]; S.dirty = true; } else calm(); return; }
    if (!T.seen) { T.seen = act === T.seq[T.i]; if (!T.seen && !a.want) a.want = T.seq[T.i]; return; }
    if (act === T.seq[T.i]) return;
    T.i += 1; S.dirty = true;
    if (T.i < T.seq.length) T.gap = now + 350;
    else { T.phase = 'copy'; T.done = 0; say('Your turn! Tap its tricks in order.', 8000); fillTrick(); }
    return;
  }
  if (T.phase === 'no') {
    if (!T.seen) { T.seen = act === 'no'; return; }
    if (act !== 'no') { T.phase = 'show'; T.i = 0; T.gap = now + 500; fillTrick(); }
    return;
  }
  if (T.phase === 'done') { if (now >= T.end) { life.trick = null; grant(); fillLife(kidById(S.kidId)); } return; }
  calm();
}
/** A trick button: the right next act makes the animal do it; a wrong one makes it shake its head and show the whole trick again. */
function trickTap(act) {
  const T = life.trick; if (!T || T.phase !== 'copy') return;
  sounds.tap();
  const r = copyTap(T.seq, T.done, act); T.done = r.done;
  if (!r.ok) { T.phase = 'no'; T.seen = false; T.a.want = 'no'; say('Not quite! Watch again.', 3000); }
  else { T.a.want = act; if (r.finished) { T.phase = 'done'; T.end = performance.now() + 1600; say('You copied it!', 3000); } }
  fillTrick();
}
/** An act's picture for its button: the animal at the moment that shows the act best (its key tick), cut to its box. */
function actPicture(a, act) {
  const b = new LiveBrain(a.live, 7); const key = ACTS[act]?.key ?? 4; let out = b.update(0, { travels: false, want: act, now: true });
  for (let i = 0; i < 80 && !(out.act === act && b.act.n > key); i += 1) out = b.update(1 / RATE, { travels: false });
  const f = drawLive(a.live, out.pose); const [x0, y0, x1, y1] = opaqueBox([f]);
  if (x1 < 0) return null;
  const w = x1 - x0 + 1; const h = y1 - y0 + 1; const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) data.set(f.data.subarray(4 * ((y0 + y) * f.w + x0), 4 * ((y0 + y) * f.w + x1 + 1)), 4 * y * w);
  return { w, h, data };
}
/** The three trick buttons under the panel while a trick is played (pressable once it is the kid's turn). */
function fillTrick() {
  const slot = S.el?.closest('.screen')?.querySelector('.pv-tray-slot'); const T = life.trick; if (!slot) return;
  if (!T) { if (slot.dataset.for?.startsWith('trick')) { slot.replaceChildren(); slot.dataset.for = ''; } return; }
  if (slot.dataset.for !== `trick|${T.a.id}`) {
    slot.dataset.for = `trick|${T.a.id}`;
    const row = document.createElement('div'); row.className = 'pv-tricks'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Copy the trick');
    for (const act of TRICKS[T.a.moves] || TRICKS.walk) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pv-trick'; b.dataset.trick = act;
      let f = null; try { f = actPicture(T.a, act); } catch { f = null; }
      if (f) b.append(pixelCanvas(f.data, f.w, f.h, 56, 3));
      const tag = document.createElement('span'); tag.textContent = TRICK_WORDS[act] || act; b.append(tag);
      b.addEventListener('click', () => trickTap(act));
      row.append(b);
    }
    slot.replaceChildren(row);
  }
  const turn = T.phase === 'copy';
  slot.querySelector('.pv-tricks').classList.toggle('turn', turn);
  for (const b of slot.querySelectorAll('.pv-trick')) { b.disabled = !turn; }
}

// ---------- a wild visitor ----------

/** Today's wild visitor (none on a visit): a paper-white puppet of its page, peeking from its hiding place until it is met, then wandering for the rest of the day. */
function wildStart(kid) {
  S.wild = null;
  if (!life.own) return;
  const v = visitorToday(kid, life.day); const t = v && pageFor(v.id); if (!t || t.kind !== 'animal') return;
  let live = null; try { live = livePuppet(paperLook(partMasks(t, LIVE_LONG)), t); } catch { live = null; }
  if (!live) return;
  const moves = t.moves === 'hop' || t.moves === 'perch' ? t.moves : 'walk'; const out = hideOut(v.hide, t.size);
  const a = { id: v.id, wild: true, moves, spot: 'wild', lane: 0, x: out.x, y: out.y, room: [0, 0], travels: moves !== 'perch', t, live, brain: new LiveBrain(live, brainSeed(kid.id, v.id, S.salt)), out: null, tile: canvasOf(1, 1), box: null, foot: footOf(drawLive(live)), asleep: sleeps(moves, new Date()), poke: false, born: 0, size: t.size };
  roam(a);
  if (!v.met) { const p = hidePlace(v.hide, t.size); Object.assign(a, { place: [p.x, p.y], face: p.face, hideAt: v.hide, peekAt: performance.now() + 1500 }); }
  S.wild = a;
}
/** How far a wild visitor wanders round where it stands. */
function roam(a) { const half = Math.ceil((a.live.geom.w * a.live.k) / 2) + 1; a.room = [Math.max(half, a.x - ROAM) - a.x, Math.min(HOLLOW.W - half, a.x + ROAM) - a.x]; }
/** The hiding wild visitor tapped: once today's chores are done its page is found, and it steps out. */
function tapWild() {
  const a = S.wild; sounds.tap();
  if (!life.open) { say(CHORES); return; }
  const kid = kidById(S.kidId); if (!kid || !meetVisitor(kid, life.day, a.id)) return;
  save();
  say(`A wild ${nameOf(a.id)} came by! Its page is on your rack now.`, 7000);
  popOut(a, () => { const [x, y] = where(a); Object.assign(a, { x, y, place: null, face: 0 }); roam(a); a.want = 'happy'; });
}

// ---------- the Hollow's daily life: the heart row, decorations, the find, wishes and gifts ----------

// life: own (the kid's own Oak Hollow, not a visit), day, open (today's chores done: rewardsOpen);
// shown (full hearts drawn in the row), fly { from, i, at } a heart flying to row place i, pop { i, at }
// a heart popping in; decor [{ id, c, s, x, y, on }] the decorations at their spots; find (today's, or
// null), sparkle { x, y, at } where it was taken; wish (the open wish, with its animal a, shown over
// it), spot (today's pat spot), rub (pat strokes so far), rubbing (a finger is down on the animal),
// bubble the drawn bubble's box; toss (a snack in the air: th the throw, at, bonk, near, home, land),
// tries (throws at this wish), drag (the tray's snack under a finger); gift { x, y } where the bundle
// sits, placing { id, c, spots } a decoration waiting to be put on a spot; wait (ms: when the next
// bubble or gift shows after a granted wish); checked (ms: the chores and the day looked at).
const life = { own: false, day: '', open: false, shown: 0, fly: null, pop: null, decor: [], find: null, sparkle: null, wish: null, spot: null, rub: rubStart(), rubbing: false, bubble: null, toss: null, tries: 0, drag: null, gift: null, placing: null, wait: 0, checked: 0 };
const ROW = [4, 4];   // the heart row's top left corner
const JUMP = { walk: 'pounce', hop: 'leap', perch: 'flap' };
const CHORES = 'Finish today\'s chores first.';
const say = (line, ms = 4000) => { S.said = line; S.saidUntil = performance.now() + ms; showHint(new Date()); };
const nameOf = (id) => pageFor(id).name.split(' ').pop().toLowerCase();
const aOrAn = (w) => (/^[aeiou]/i.test(w) ? 'an' : 'a');

/** The screen opens (or a visit shows): today's wishes are drawn from the animals in the panel, and what the kid has is read. */
function lifeStart(kid) {
  const own = !visit.id; const day = today();
  Object.assign(life, { own, day, fly: null, pop: null, sparkle: null, wish: null, rub: rubStart(), rubbing: false, bubble: null, toss: null, tries: 0, placing: null, wait: 0, checked: performance.now(), hide: null, trick: null });
  dropDrag();
  if (own && startWishes(kid, day, S.animals.map((a) => a.id))) save();
  life.open = own && rewardsOpen(state, kid, day).open;
  lifeRead(kid);
}

/** What the kid's document says now: the row, the decorations, and (their own Oak Hollow) the find, the open wish and the gift. */
function lifeRead(kid) {
  const c = kid.craft || {};
  if (!life.fly && !life.pop) life.shown = Math.min(HEARTS_FOR_GIFT, Number(c.hearts) || 0);
  life.decor = Object.entries(c.decor || {}).map(([id, e]) => { const s = SPOTS.find((p) => p.id === e?.s); return s && decorById(id) ? { id, c: Number(e.c) || 0, s: s.id, x: s.x, y: s.y, on: s.on } : null; }).filter(Boolean);
  const was = life.wish;
  life.find = null; life.wish = null; life.gift = null; life.spot = null;
  if (life.own) {
    life.find = findToday(kid, life.day);
    const w = openWish(kid, life.day); const a = w && S.animals.find((b) => b.id === w.p);
    if (a) life.wish = { ...w, a };
    if (!a || w.i !== was?.i) { life.rub = rubStart(); life.tries = 0; }
    if (life.wish?.k === 'pat') life.spot = patSpot(kid.id, a.id, life.day, a.t);
    if (c.gift && !life.placing) life.gift = giftSpot(c.gift.from);
  }
  touchy();
  fillLife(kid);
  S.dirty = true;
}

/** Where a gift's bundle sits: at the feet of the animal it came from, or by the den when that animal is not here. */
function giftSpot(from) {
  const a = S.animals.find((b) => b.id === from);
  if (!a) { const den = HOLLOW.homes.find((h) => h.id === 'oak-den') || HOLLOW.homes[0]; return { x: den.x + 30, y: den.y + 6 }; }
  if (a.moves === 'perch') return { x: a.x - 4, y: HOLLOW.perch.y + 34 };   // in front of the stump it stands on
  return { x: clamp(a.x + (a.x > HOLLOW.W - 40 ? -16 : 16), 10, HOLLOW.W - 10), y: a.y + 1 };
}

/** A pat wish open to play: the panel keeps a finger's moves to itself (no scrolling while rubbing). */
function touchy() { if (S.cv) S.cv.style.touchAction = life.wish?.k === 'pat' && life.open ? 'none' : ''; }

/** Once a second: today's chores done since the screen opened, or a new day. */
function lifeClock(now) {
  if (!life.own || now - life.checked < 1000) return;
  life.checked = now;
  const kid = kidById(S.kidId); if (!kid) return;
  if (today() !== life.day) { lifeStart(kid); return; }
  const open = rewardsOpen(state, kid, life.day).open;
  if (open !== life.open) { life.open = open; lifeRead(kid); }
}

function lifeFrame() {
  const now = performance.now();
  lifeClock(now);
  if (life.fly) { S.dirty = true; if (now - life.fly.at > 700) { life.pop = { i: life.fly.i, at: now }; life.shown = Math.min(HEARTS_FOR_GIFT, life.fly.i + 1); life.fly = null; } }
  if (life.pop) { S.dirty = true; if (now - life.pop.at > 340) life.pop = null; }
  if (life.sparkle) { S.dirty = true; if (now - life.sparkle.at > 600) life.sparkle = null; }
  if (life.placing) S.dirty = true;
  if (life.toss) tossStep(now);
  if (life.trick) trickStep(now);
  if (life.wait && now > life.wait && !life.fly && !life.pop) {
    life.wait = 0;
    const kid = kidById(S.kidId); if (!kid) return;
    const had = Boolean(life.gift); lifeRead(kid);
    if (life.gift && !had) say(`The ${nameOf(kid.craft.gift.from)} brought a gift! Tap it to open.`, 6000);
    else if (!life.wish && !life.gift) say('That\'s all the wishes today. Come back tomorrow!', 6000);
  }
}

// where an animal's head top and mouth are in the panel now
function headOf(a, which) {
  const L = a.live; const out = a.out || { x: 0, lift: 0, facing: 1 }; const g = L.geom[which]; const [x, y] = where(a);
  return [Math.round(x + (a.face || out.facing || 1) * g[0] * L.k), Math.round(y - out.lift + g[1] * L.k)];
}

/** A wish granted: the animal's happy act, a heart flies to the row, then the next bubble (or the gift). */
function grant() {
  const kid = kidById(S.kidId); const w = life.wish; if (!kid || !w || visit.id) return;
  const at = Math.min(HEARTS_FOR_GIFT - 1, Number(kid.craft?.hearts) || 0);
  const r = grantWish(kid, life.day, w.i); if (!r) return;
  save();
  sounds.tap();
  endRub(); w.a.held = false; w.a.want = 'happy';
  life.fly = { from: headOf(w.a, 'top'), i: at, at: performance.now() };
  Object.assign(life, { wish: null, bubble: null, toss: null, spot: null, rub: rubStart(), wait: performance.now() + (r.gift ? 1700 : 1200) });
  touchy(); fillLife(kid);
}

// ---------- taps on the life in the panel ----------

/**
 * A tap at panel pixel (x, y): over (before the animals: a spot being chosen, the bubble) or on the
 * ground (after them: the gift, the find; an animal standing over one takes the tap). Returns
 * whether it took the tap.
 */
function lifeTap(x, y, over) {
  const reach = Math.max(6, 16 / (S.k || 1));
  const near = (cx, cy, rx, ry) => Math.abs(x - cx) <= Math.max(reach, rx) && Math.abs(y - cy) <= Math.max(reach, ry);
  if (life.placing && over) {
    const b = decorBox(life.placing.id, life.placing.c);
    const s = life.placing.spots.find((p) => near(p.x + b.x + b.w / 2, p.y + b.y + b.h / 2, b.w / 2 + 2, b.h / 2 + 2));
    if (s) { place(s); return true; }
  }
  const b = life.bubble;
  if (b && near(b[0] + b[2] / 2, b[1] + b[3] / 2, b[2] / 2 + 2, b[3] / 2 + 2)) { tapBubble(); return true; }
  if (over) return false;
  const g = life.gift;
  if (g && near(g.x, g.y - 6, 8, 8)) { tapGift(); return true; }
  const f = life.find;
  if (f && near(f.x, f.y, 6, 6)) { tapFind(); return true; }
  return false;
}

function tapBubble() {
  sounds.tap();
  const w = life.wish; if (!w) return;
  if (!life.open) { say(CHORES); return; }
  if (w.k === 'pat') say(`The ${nameOf(w.p)} wants a pat. Rub it where it likes it best!`);
  else if (w.k === 'snack') say(`The ${nameOf(w.p)} is hungry. Toss it the snack from the tray!`);
  else if (w.k === 'hide') hideStart();
  else if (w.k === 'trick') trickStart();
}

function tapFind() {
  sounds.tap();
  if (!life.open) { say(CHORES); return; }
  const kid = kidById(S.kidId); const f = kid && takeFind(kid, life.day); if (!f) return;
  save();
  life.sparkle = { x: f.x, y: f.y, at: performance.now() }; life.find = null; S.dirty = true;
  const name = (FINDS.find((x) => x.id === f.id)?.name || 'thing').toLowerCase();
  say(`You found ${aOrAn(name)} ${name}!`);
  fillLife(kid, f.id);
}

function tapGift() {
  sounds.tap();
  const kid = kidById(S.kidId); const g = kid?.craft?.gift; if (!g) return;
  if (!life.open) { say(CHORES); return; }
  if (g.kind === 'decor' && !kid.craft.decor?.[g.id]) {   // a new decoration: the kid picks its spot
    life.placing = { id: g.id, c: Number(g.c) || 0, spots: freeSpots(kid, g.id) };
    life.gift = null; S.dirty = true;
    const name = decorById(g.id).name.toLowerCase();
    say(`${aOrAn(name) === 'an' ? 'An' : 'A'} ${name}! Tap a glowing spot to put it there.`, 10000);
    return;
  }
  const r = openGift(kid, life.day); if (!r) return;
  save();
  say(r.kind === 'page' ? 'A new page! It\'s on your rack now.' : `The ${decorById(r.id).name.toLowerCase()} has a new color!`, 6000);
  lifeRead(kid);
}

function place(s) {
  const kid = kidById(S.kidId); const p = life.placing; if (!kid || !p) return;
  const r = openGift(kid, life.day, s.id); if (!r) return;
  save();
  sounds.tap();
  life.placing = null;
  const v = VARIANTS[r.id]?.[r.c]?.name; const name = decorById(r.id).name.toLowerCase();
  say(`${v ? `${v[0].toUpperCase()}${v.slice(1)} ${name}` : decorById(r.id).name}! It's here for good.`, 6000);
  lifeRead(kid);
}

// ---------- a pat: rubbing over the animal ----------

const panelAt = (e) => { const r = S.cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * HOLLOW.W, ((e.clientY - r.top) / r.height) * HOLLOW.H]; };
/** The animal's parts as colors, posed like the animal (made once a page). */
const partsOf = (a) => (a.set.parts ||= livePuppet(partLook(partMasks(a.t, LIVE_LONG)), a.t));
/** What is under panel pixel (x, y) of a pat-wishing animal: 'spot' (today's spot), 'off' (another part) or null. */
function partUnder(a, x, y) {
  if (!a.at || !a.out || !life.spot) return null;
  const i = partAt(drawLive(partsOf(a), a.out.pose), x - a.at.X, y - a.at.Y);
  return i < 0 ? null : life.spot.parts.includes(a.t.parts[i].id) ? 'spot' : 'off';
}

function onDown(e) {
  S.down = { x: e.clientX, y: e.clientY, far: 0 };
  const w = life.wish;
  if (!life.own || !w || w.k !== 'pat' || !life.open || S.card) return;
  const [x, y] = panelAt(e); const b = w.a.box;
  if (!b || x < b[0] || x >= b[0] + b[2] || y < b[1] || y >= b[1] + b[3]) return;
  life.rubbing = true; S.down.rub = true; w.a.held = true; w.a.want = 'idle';   // it holds still to be patted
  life.rub = { ...rubStart(), n: life.rub.n };
  try { S.cv.setPointerCapture(e.pointerId); } catch { /* a pointer the page cannot hold */ }
  onRub(e);
}
function onRub(e) {
  if (S.down) S.down.far = Math.max(S.down.far, Math.hypot(e.clientX - S.down.x, e.clientY - S.down.y));
  const w = life.wish;
  if (!life.rubbing || !w || w.k !== 'pat') return;
  const [x, y] = panelAt(e);
  const r = rubMove(life.rub, x, y, partUnder(w.a, x, y)); life.rub = r.rub;
  const act = w.a.out?.act;
  if (r.wrong) { w.a.want = 'shake'; say('Not there... try somewhere else!', 2500); } else if (act !== 'idle' && act !== 'shake' && act !== 'happy') w.a.want = 'idle';
  if (r.stroke) { S.dirty = true; if (life.rub.n >= STROKES) grant(); }
}
function onUp() {
  if (S.down?.far > (S.down?.rub ? 3 : 10)) S.rubbed = performance.now();   // the click that ends a rub (or a drag) is not a tap
  S.down = null;
  endRub();
}
function endRub() { if (!life.rubbing) return; life.rubbing = false; if (life.wish) life.wish.a.held = false; }

// ---------- a snack, tossed from the tray ----------

/** An animal's snack at the panel's size ({ w, h, data, cv, berry }): the kid's own drawn one, or a berry. */
function snackOf(a) {
  if (a.snack) return a.snack;
  const sn = a.set?.extras?.snack; let f = null;
  if (sn) { try { f = shrinkSprite({ w: sn.w, h: sn.h, data: spriteRgba(sn, null) }, 9); } catch { f = null; } }
  if (!f?.w) {
    const data = new Uint8ClampedArray(9 * 9 * 4);
    paintWishIcon((x, y, c) => { data.set([1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(255), 4 * (y * 9 + x)); }, 'snack', [0, 0]);
    f = { w: 9, h: 9, data, berry: true };
  }
  f.cv = frameCanvas(f);
  a.snack = f;
  return f;
}

function trayDown(e) {
  const w = life.wish; if (!w || w.k !== 'snack') return;
  e.preventDefault();
  dropDrag();
  const f = snackOf(w.a); const ghost = Object.assign(document.createElement('canvas'), { className: 'pv-ghost', width: f.w, height: f.h });
  ghost.getContext('2d').drawImage(f.cv, 0, 0);
  const k = S.k || 2; Object.assign(ghost.style, { width: `${f.w * k}px`, height: `${f.h * k}px` });
  const tray = e.currentTarget.getBoundingClientRect();
  life.drag = { x0: e.clientX, y0: e.clientY, from: tray.left + tray.width / 2, samples: [{ x: e.clientX, y: e.clientY, t: performance.now() }], ghost, move: (ev) => trayMove(ev), up: (ev) => trayUp(ev) };
  win.addEventListener('pointermove', life.drag.move); win.addEventListener('pointerup', life.drag.up); win.addEventListener('pointercancel', life.drag.up);
}
function trayMove(e) {
  const d = life.drag; if (!d) return;
  d.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (d.samples.length > 12) d.samples.shift();
  if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 8 && !d.ghost.isConnected) document.body.append(d.ghost);
  d.ghost.style.left = `${e.clientX - d.ghost.offsetWidth / 2}px`; d.ghost.style.top = `${e.clientY - d.ghost.offsetHeight / 2}px`;
}
function trayUp(e) {
  const d = life.drag; if (!d) return;
  trayMove(e); dropDrag();
  const w = life.wish; if (!w || w.k !== 'snack' || !S.cv) return;
  if (!life.open) { sounds.tap(); say(CHORES); return; }
  if (life.toss) return;
  const r = S.cv.getBoundingClientRect(); const k = r.width / HOLLOW.W;
  let th;
  if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 12) {   // a plain tap: at the wishing animal, from under the panel
    th = aimAt([clamp((d.from - r.left) / k, 4, HOLLOW.W - 4), HOLLOW.H + 4], headOf(w.a, 'mouth'), 0.8);
  } else {   // a flick: from where it was let go, as fast and the way the finger went
    const [vx, vy] = flickSpeed(d.samples).map((v) => v / k); const sp = Math.hypot(vx, vy); const cut = sp > 700 ? 700 / sp : 1;
    th = { x: clamp((e.clientX - r.left) / k, -4, HOLLOW.W + 4), y: Math.min(HOLLOW.H + 4, (e.clientY - r.top) / k), vx: vx * cut, vy: vy * cut };
  }
  sounds.tap();
  life.toss = { th, at: performance.now(), bonk: !life.tries && bonks(S.kidId, life.day, w.i), near: false, home: null, land: 0, p: [th.x, th.y] };
  life.tries += 1; w.a.held = true;
}
function dropDrag() {
  const d = life.drag; if (!d) return;
  life.drag = null; d.ghost.remove();
  win.removeEventListener('pointermove', d.move); win.removeEventListener('pointerup', d.up); win.removeEventListener('pointercancel', d.up);
}

/** The snack in the air: it comes near and the animal jumps and catches it (the first throw now and then bonks off its nose), or it lands and is gone. */
function tossStep(now) {
  const T = life.toss; const w = life.wish; S.dirty = true;
  if (!w || w.k !== 'snack') { life.toss = null; return; }
  const a = w.a; const m = headOf(a, 'mouth');
  const done = () => { life.toss = null; a.held = false; };
  if (T.land) { if (now - T.land > 1200) done(); return; }   // lying on the ground a moment
  if (T.home) {   // caught: into its mouth
    const u = clamp((now - T.home.at) / 250, 0, 1);
    T.p = [T.home.from[0] + (m[0] - T.home.from[0]) * u, T.home.from[1] + (m[1] - T.home.from[1]) * u];
    if (u >= 1) { done(); grant(); }
    return;
  }
  const t = (now - T.at) / 1000; const p = arcAt(T.th, t); T.p = p;
  if (!T.near && within(p, m, NEAR)) { T.near = true; if (!T.bonk) a.want = JUMP[a.moves] || 'pounce'; }
  if (T.bonk && within(p, m, CATCH)) {   // off its nose and down
    T.th = bounceOff(p, T.th.vx); T.at = now; T.bonk = false; T.bonked = true;
    a.want = 'shake'; say('Bonk! Right off its nose. Try again!', 2500);
    return;
  }
  if (T.near && !T.bonk && !T.bonked && (within(p, m, CATCH + 4) || a.out?.act === JUMP[a.moves])) { T.home = { from: p, at: now }; return; }
  const falling = T.th.vy + GRAVITY * t > 0; const floor = clamp(a.y + 3, HOLLOW.ground[0], HOLLOW.H - 3);
  if (falling && p[1] >= floor && p[0] > -4 && p[0] < HOLLOW.W + 4) { T.land = now; T.p = [p[0], floor]; return; }
  if (t > 4 || p[0] < -16 || p[0] > HOLLOW.W + 16) done();
}

// ---------- drawing the life ----------

const decorArt = new Map();   // a decoration's picture, by id, color, night, frame and how it hangs
const CORD = 14;              // a bird house on the limb hangs this far under it: its roof's top at the spot
/** A decoration at its spot (a lantern at night is painted fresh: its light flickers). */
function decorAt(cx, put, d) {
  const limb = d.s === 'limb';
  const o = { night: S.night, t: S.vt, ...(d.on === 'tree' ? { hang: limb ? 'branch' : 'trunk', cord: CORD } : {}) };
  const y = limb ? d.y - CORD : d.y;
  if (d.id === 'lantern' && S.night) { paintDecor(put, d.id, d.c, [d.x, y], o); return; }
  const frame = d.id === 'pinwheel' ? Math.floor(S.vt * 6) % 2 : 0;
  const key = `${d.id}|${d.c}|${S.night ? 1 : 0}|${frame}|${o.hang || ''}`;
  let cv = decorArt.get(key);
  if (!cv) { cv = canvasOf(64, 64); const g = cv.getContext('2d'); paintDecor((x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); }, d.id, d.c, [32, 40], { ...o, frame }); decorArt.set(key, cv); }
  cx.drawImage(cv, d.x - 32, y - 40);
}

const outlines = new Map();
/** A decoration's outer outline pixels round its anchor (gaps inside it, like a bench's slats, left out), for a spot it may go on. */
function outlineOf(id) {
  if (!outlines.has(id)) {
    const on = new Set(); paintDecorSilhouette((x, y) => on.add(`${x},${y}`), id, [0, 0]);
    const xy = [...on].map((p) => p.split(',').map(Number));
    const xs = xy.map((p) => p[0]); const ys = xy.map((p) => p[1]);
    const x0 = Math.min(...xs) - 1; const x1 = Math.max(...xs) + 1; const y0 = Math.min(...ys) - 1; const y1 = Math.max(...ys) + 1;
    const out = new Set(); const stack = [[x0, y0]];   // the outside: empty pixels reached from the box's edge
    while (stack.length) {
      const [x, y] = stack.pop(); const k = `${x},${y}`;
      if (x < x0 || x > x1 || y < y0 || y > y1 || out.has(k) || on.has(k)) continue;
      out.add(k); stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    outlines.set(id, xy.filter(([x, y]) => out.has(`${x - 1},${y}`) || out.has(`${x + 1},${y}`) || out.has(`${x},${y - 1}`) || out.has(`${x},${y + 1}`)));
  }
  return outlines.get(id);
}

/** Over the scene: the wish bubble, spots to choose, the snack in the air, the find's sparkle, then the heart row and a heart on its way. */
function drawLife(cx, put) {
  life.bubble = null;
  const w = life.wish; const now = performance.now();
  for (const a of everyone()) {   // a camping animal dreams of its home
    if (!a.bubble?.w || !a.out) continue;
    const [hx, hy] = headOf(a, 'top'); paintHomeBubble(put, a.bubble, [clamp(hx, 12, HOLLOW.W - 12), clamp(hy - 2, 26, HOLLOW.H - 4)], { night: S.night });
  }
  const T = life.trick;
  if (T?.phase === 'show' && !T.gap && T.seen) { const [hx, hy] = headOf(T.a, 'top'); paintNumber(put, T.i + 1, [clamp(hx, 7, HOLLOW.W - 7), clamp(hy - 3, 13, HOLLOW.H)], { night: S.night }); }
  if (w && w.a.out && !w.a.asleep && !life.fly && !life.wait && !life.hide && !life.trick && !w.a.place) {
    const [hx, hy] = headOf(w.a, 'top'); const tip = [clamp(hx, 9, HOLLOW.W - 9), clamp(hy - 2, 25, HOLLOW.H - 4)];
    const sn = w.k === 'snack' ? snackOf(w.a) : null;
    const inn = paintWish(put, w.k, tip, { night: S.night, dim: !life.open, icon: !sn || sn.berry });
    if (sn && !sn.berry) { cx.globalAlpha = life.open ? 1 : 0.45; cx.drawImage(sn.cv, inn.x + ((inn.w - sn.w) >> 1), inn.y + ((inn.h - sn.h) >> 1)); cx.globalAlpha = 1; }
    life.bubble = [inn.x - 3, inn.y - 3, 15, 22];
  }
  if (life.placing) {
    const glow = (0.75 + 0.25 * Math.sin(now / 160)).toFixed(2); const dashes = outlineOf(life.placing.id).filter(([x, y]) => !((x + y) & 2));
    for (const s of life.placing.spots) {   // dashes of light, each with a dark pixel under it so it reads on any ground
      for (const [x, y] of dashes) put(s.x + x, s.y + y + 1, 'rgba(42,32,51,0.45)');
      for (const [x, y] of dashes) put(s.x + x, s.y + y, `rgba(255,248,206,${glow})`);
    }
  }
  const toss = life.toss;
  if (toss?.p && w) { const sn = snackOf(w.a); cx.drawImage(sn.cv, Math.round(toss.p[0] - sn.w / 2), Math.round(toss.p[1] - sn.h / 2)); }
  if (life.sparkle) {
    const u = (now - life.sparkle.at) / 600; const { x, y } = life.sparkle; const c = `rgba(255,248,200,${(1 - u).toFixed(2)})`; const r = 2 + 6 * u;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [-0.7, -0.7]]) put(Math.round(x + dx * r), Math.round(y + dy * r), c);
    put(x, y, c);
  }
  paintHearts(put, ROW, life.shown, { night: S.night });
  if (life.pop) paintHeartPop(put, [ROW[0] + life.pop.i * HEART.step, ROW[1]], Math.min(2, Math.floor((now - life.pop.at) / 110)), { night: S.night });
  if (life.fly) {
    const u = clamp((now - life.fly.at) / 700, 0, 1); const e = u * u * (3 - 2 * u); const [x0, y0] = life.fly.from; const x1 = ROW[0] + life.fly.i * HEART.step; const y1 = ROW[1];
    paintHeart(put, [Math.round(x0 - 4 + (x1 - x0 + 4) * e), Math.round(y0 - 10 + (y1 - y0 + 10) * e - 18 * Math.sin(Math.PI * u))], true, { night: S.night });
  }
}

// ---------- under the panel: the tray, the finds and the decoration set ----------

/** A small canvas painted through put at its own pixels, shown `k` CSS px a pixel. */
function spriteCanvas(w, h, paint, k) {
  const cv = canvasOf(w, h); const g = cv.getContext('2d');
  paint((x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); });
  Object.assign(cv.style, { width: `${w * k}px`, height: `${h * k}px` });
  return cv;
}

function fillLife(kid, fresh = null) {
  const box = S.el?.closest('.screen')?.querySelector('.pv-life'); if (!box) return;
  const c = kid.craft || {}; const have = c.finds || {};
  const got = FINDS.filter((f) => Number(have[f.id]) > 0).length;
  box.querySelector('.pv-finds-t').textContent = `Finds: ${got} of ${FINDS.length}`;
  box.querySelector('.pv-finds').replaceChildren(...FINDS.map((f) => {
    const n = Number(have[f.id]) || 0; const el = document.createElement('span');
    el.className = `pv-find${n ? ' got' : ''}${f.id === fresh ? ' fresh' : ''}`; el.dataset.find = f.id;
    el.setAttribute('aria-label', n ? `${f.name}${n > 1 ? `, ${n}` : ''}` : 'Not found yet');
    el.append(spriteCanvas(11, 10, (put) => paintFindSilhouette(put, f.id, [5, 9], n > 0), 3));
    if (n > 1) { const b = document.createElement('b'); b.textContent = n; el.append(b); }
    return el;
  }));
  box.querySelector('.pv-set').replaceChildren(...DECOR.map((d) => {
    const e = c.decor?.[d.id]; const el = document.createElement('span');
    el.className = `pv-deco${e ? ' got' : ''}`; el.dataset.decor = d.id; el.setAttribute('aria-label', e ? d.name : 'Not given yet');
    el.append(spriteCanvas(32, 26, (put) => paintDecorSilhouette(put, d.id, d.on === 'tree' ? [16, 4] : [16, 23], Boolean(e), Number(e?.c) || 0), 2));
    return el;
  }));
  const slot = box.querySelector('.pv-tray-slot'); const w = life.wish;
  if (life.trick) { fillTrick(); return; }
  if (w?.k !== 'snack') { slot.replaceChildren(); slot.dataset.for = ''; return; }
  if (slot.dataset.for === w.a.id && slot.firstChild) return;
  slot.dataset.for = w.a.id;
  const t = document.createElement('button'); t.className = 'pv-tray'; t.type = 'button';
  t.setAttribute('aria-label', `Snack tray: drag the snack toward the ${nameOf(w.p)}, or tap to toss it`);
  const sn = w.a.set?.extras?.snack; const f = snackOf(w.a);
  t.append(sn && !f.berry ? pixelCanvas(spriteRgba(sn, null), sn.w, sn.h, 48, 2) : pixelCanvas(f.data, f.w, f.h, 40, 5));
  const tag = document.createElement('span'); tag.textContent = 'Toss!'; t.append(tag);
  t.addEventListener('pointerdown', trayDown);
  slot.replaceChildren(t);
}

/** For tests: the life on screen (positions in panel pixels). spotAt: a pixel well inside today's pat spot on the wishing animal now. */
function lifeState() {
  const w = life.wish; let spotAt = null;
  if (w?.k === 'pat' && w.a.at && w.a.out && life.spot) {
    const f = drawLive(partsOf(w.a), w.a.out.pose); const ids = new Set(life.spot.parts);
    const on = (u, v) => { const i = partAt(f, u, v, 0); return i >= 0 && ids.has(w.a.t.parts[i].id); };
    let best = -1;
    for (let v = 0; v < f.h; v += 1) for (let u = 0; u < f.w; u += 1) {
      if (!on(u, v)) continue;
      let n = 0; for (let dv = -2; dv <= 2; dv += 1) for (let du = -3; du <= 3; du += 1) if (on(u + du, v + dv)) n += 1;
      if (n > best) { best = n; spotAt = [w.a.at.X + u + 0.5, w.a.at.Y + v + 0.5]; }
    }
  }
  return {
    own: life.own, open: life.open, hearts: life.shown, decor: life.decor.map((d) => ({ id: d.id, s: d.s })), find: life.find,
    wish: w ? { i: w.i, p: w.p, k: w.k } : null, spot: life.spot?.spot || null, spotAt, strokes: life.rub.n, bubble: life.bubble,
    toss: Boolean(life.toss), gift: life.gift,
    hide: life.hide ? { found: life.hide.found, spot: life.hide.a.hideAt?.id || null, settled: Boolean(life.hide.a.hideAt && !life.hide.a.trip), peek: life.hide.a.peek || life.hide.a.peekLast } : null,
    trick: life.trick ? { phase: life.trick.phase, seq: [...life.trick.seq], done: life.trick.done } : null, placing: life.placing ? life.placing.spots.map((s) => ({ id: s.id, x: s.x, y: s.y })) : null, busy: Boolean(life.fly || life.pop || life.wait),
  };
}

// ---------- who lives here, and the hint ----------

function fillStrip(kid) {
  const who = S.el.closest('.screen')?.querySelector('.pv-who'); if (!who) return;
  S.hint = who.querySelector('.pv-hint');
  const room = win.innerWidth <= 700 ? 40 : 64;
  for (const b of who.querySelectorAll('[data-pv-tile]')) { const id = b.dataset.pvTile; const f = tilePicture(kid, id, b.classList.contains('on'), puppetOf(kid, id)?.live); if (f) b.replaceChildren(pixelCanvas(f.data, f.w, f.h, room, 2)); }
  who.onclick = (e) => { const b = e.target.closest('[data-pv-tile]'); if (b) tapTile(b.dataset.pvTile, b.classList.contains('on'), Boolean(b.dataset.away)); };
  showHint(new Date());
}
/** A tile tapped: an animal alive here opens its card; a page not alive yet says what to do. */
function tapTile(id, alive, away) {
  sounds.tap();
  if (alive) { if (S.animals.some((a) => a.id === id)) { S.pending = null; openCard(id); } return; }
  S.said = tileLine(id, away);
  S.saidUntil = performance.now() + 4000;
  showHint(new Date());
}
function showHint(now) {
  if (!S.hint) return;
  const t = S.said && performance.now() < S.saidUntil ? S.said : visit.id && visit.status !== 'here' ? visitLine(kidOf(S.kidId), visit.status) : hintNow(S.animals, S.homes, now, S.night, Boolean(visit.id));
  if (S.hint.textContent !== t) S.hint.textContent = t;
}

// ---------- the portrait card ----------

function openCard(id) {
  const kid = kidOf(S.kidId); const set = kid && puppetOf(kid, id);
  const screen = S.el?.closest('.screen'); if (!set || !screen) return;
  closeCard();
  S.card = id;
  const page = pageFor(id); const since = sinceLine(kid.craft?.pages?.[id]?.d || heldArt(kid.id, id)?.doc?.day, today());
  const veil = document.createElement('div'); veil.className = 'pv-veil';
  veil.innerHTML = `
    <div class="card pv-card" role="dialog" aria-label="${esc(page.name)}" data-id="${esc(id)}">
      <button class="btn ghost round pv-x" data-pv="close" aria-label="Close">✕</button>
      <h2 class="pv-name">${esc(page.name)}</h2>
      <div class="pv-portrait"></div>
      ${set.extras.name ? '<div class="cr-px pv-sign"></div>' : ''}
      ${set.extras.snack ? '<div class="pv-extras"><figure class="pv-snack"><div class="cr-px"></div><figcaption>Snack</figcaption></figure></div>' : ''}
      ${page.fact ? `<p class="rk-fact pv-fact">${esc(page.fact)}</p>` : ''}
      ${since ? `<p class="rk-since pv-since">${esc(since)}</p>` : ''}
    </div>`;
  veil.addEventListener('click', (e) => { if (e.target === veil || e.target.closest('[data-pv="close"]')) { sounds.tap(); closeCard(); } });
  screen.append(veil);
  const phone = win.innerWidth <= 700;
  const a = S.animals.find((b) => b.id === id); const bg = S.bg;
  // the picture box: the painted panel round where the animal stands, its feet on the strip's ground
  const back = (g, cols, rows, ground) => {
    g.fillStyle = S.night ? '#203640' : '#6a9a57'; g.fillRect(0, 0, cols, rows);
    if (!bg) return;
    const w = Math.min(cols, HOLLOW.W); const h = Math.min(rows, HOLLOW.H); const fx = a ? a.x + (a.out?.x || 0) : HOLLOW.W / 2;
    const sx = clamp(Math.round(fx - w / 2), 0, HOLLOW.W - w); const sy = clamp((a ? a.y : HOLLOW.ground[1]) - (ground - 1), 0, HOLLOW.H - h);
    g.drawImage(bg, sx, sy, w, h, (cols - w) >> 1, rows - h, w, h);
  };
  S.player = playStrip(veil.querySelector('.pv-portrait'), () => set.live, { span: 1.5, stay: true, mid: true, maxH: phone ? 240 : 300, seed: brainSeed(kid.id, id, S.salt + 1), back });
  const sign = veil.querySelector('.pv-sign');
  if (sign) { const s = signRgba(set.extras.name); sign.replaceChildren(pixelCanvas(s.rgba, s.w, s.h, phone ? 300 : 360, 4)); }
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
  'preserve-back': () => { leave(); endVisit(); ui.view = 'kid'; render(); },
  'preserve-visit': (el) => {
    const me = kidById(ui.kidId); if (!me) return;
    S.said = '';
    startVisit(me, el.dataset.kid, (line) => { S.said = line; S.saidUntil = performance.now() + 4000; showHint(new Date()); });
  },
  'preserve-home': () => { sounds.tap(); closeCard(); endVisit(); S.said = ''; render(); win?.scrollTo(0, 0); },
};
