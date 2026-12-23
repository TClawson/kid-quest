// Coral Cove, the ocean behind the Craft House's back door: the kid's ocean pages that came to life,
// swimming in one painted panel (coveart.js). It is the second place of the preserve: a button in Oak
// Hollow (craftpreserve.js) dives down to it, and the same button, or the oak-leaf sign on the buoy's
// rope, comes back up. Looking is always open.
//
// Every animal has its own mind (craftswim.js SwimBrain) and its own water (coverules.js WATERS); twice
// a second whoever is in another's way is steered elsewhere (apart). A tap pokes an animal and, once it
// reacts, opens its card (preservekit.js); a tap on the school of little fish scatters it. At
// bedtime (8 PM in Denver until sunrise) they sleep hanging in the water, all but the jellyfish, which
// glows in the kid's own colors after dark (NIGHT_GLOW).
//
// Stir the water: a finger (or the mouse) held still on the water for a moment, then drawn, leaves a trail
// of bubbles, a glowing one after dark. Once today's chores are done the nearest animal that is awake swims
// along it. A finger that moves at once pans the view, as in Oak Hollow.
//
// The three homes (the kelp forest, the coral reef, the sea arch) stand on the sand once the kid's page is alive, before that as
// a dashed ghost while it is on the rack. Now and then, or when the kid taps its home, an animal swims home (coverules.js
// wayIn): among the kelp, into the reef's cave, through the arch; at bedtime the smallest of each home sleeps in it.
//
// The panel is one canvas at COVE's size, grown by a CSS transform to whole device pixels, in a stage that
// scrolls sideways; "Everyone" shows all of it at once. Drawn 12 times a second: the painting, the light, the
// far fish, the kelp, the stirred water's glow, the homes with whoever is in them, the animals (each with a pale edge, so a blue one still shows on blue water), the
// kelp in front and the surface. The humpback whale is far, behind them all and the homes; the hermit crab walks on the sand in front.

import { ui, state, kidById, render, today } from './ctx.js';
import { PAGES, pageFor } from './craftpages.js';
import { drawLive, fxPixels } from './craftlive.js';
import { brainOf } from './craftswim.js';
import { heldArt } from './craftstore.js';
import { pixelCanvas, livePuppet } from './craftshow.js';
import { partMasks } from './craftpage.js';
import { LIVE_LONG } from './craftrules.js';
import { shownNight } from './nightfx.js';
import { sounds } from './fx.js';
import { rackPages } from './craftrack.js';
import { rewardsOpen } from './preservelife.js';
import { nightTint } from './preserveart.js';
import { stripOf, tilePicture } from './preservestrip.js';
import { tapPick } from './preserveplay.js';
import { artHere, puppetOf, canvasOf, frameCanvas, spriteCanvas, bedtime, brainSeed, allIcon, paintBackIcon, portraitCard, homePicture } from './preservekit.js';
import { leftFor, newestOf } from './preserveview.js';
import { COVE, KELP_STEPS, KELP_BOX, SURF_STEPS, SURF_H, SHAFT_H, NET_STEPS, NET_TOP, NET_H, covePixels, kelpPixels, shaftPixels, netPixels, surfPixels, sandShadow, sandTop, paintSchool, paintBubble, paintSparkle } from './coveart.js';
import { NIGHT_GLOW, coveCast, coveHomes, standAt, wayIn, guests, sleeperOf, homeLine, watersOf, bodyIn, faceOf, sandRow, apart, STIR_MS, HOLD_MS, stirAt, whoFollows, schoolAt, COVE_EMPTY, coveHint, coveTile } from './coverules.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const win = globalThis.window;

// on: mounted; cv the panel; layers: its painted canvases for the day or the night; animals: [{ id, t, live, set, brain, x, y (where its
// middle starts), room, depth, tall (from its middle down to its feet row), out, asleep, poke, want, box, hit, tile, glow }]; trail: the stirred
// spots; homes: [{ id, x, y, look, way, hover, art (preservekit.js homePicture), org (where its picture's corner is), box, door, open, next (ms: when someone goes home) }]; an animal's visit:
// { h, phase ('to' its gate, 'in', 'stay', 'out'), gate, at, exit, turn, since, until }; down: a finger or the mouse on the water; stir: it is stirring; tail { a, i }: who follows the trail, and the next spot;
// stirred: the kid stirred since they came; bubbles: loose ones; shoo: the school was tapped; sparks: the lights of a stirred spot, by day and by night; view { x, wide, key }.
const S = { on: false, kidId: null, salt: 0, el: null, cv: null, k: 0, layers: null, night: false, bed: false, homes: [], animals: [], raf: 0, last: 0, drawn: 0, tick: 0, checked: 0, dirty: true, card: null, player: null, pending: null, trail: [], down: null, stir: false, tail: null, stirred: false, bubbles: [], shoo: null, sparks: [], seed: 1, view: null, kept: new Map(), hint: null, said: '', saidUntil: 0, panned: 0, told: false };

/** For tests: what the Cove shows (boxes in panel pixels). */
export function coveState() {
  return { on: S.on, night: S.night, bed: S.bed, card: S.card, stirring: S.stir, trail: S.trail.length, follows: S.tail?.a.id || null, school: S.on ? schoolAt(S.seed, S.t || 0, S.shoo) : null, view: S.view ? { x: S.view.x, wide: S.view.wide, k: S.k } : null, animals: S.animals.map((a) => ({ id: a.id, act: a.out?.act || null, asleep: a.asleep, x: where(a)[0], y: where(a)[1], box: a.box, visit: a.visit?.phase || null })), homes: S.homes.map((h) => ({ id: h.id, look: h.look, box: h.box, open: h.open, in: S.animals.filter((a) => insideOf(a) === h).map((a) => a.id) })) };
}

const awake = (id) => NIGHT_GLOW.includes(id);
const onRack = (kid) => { const on = new Set(rackPages(kid).map((p) => p.id)); return (id) => on.has(id); };
/** Where an animal's middle is now, panel pixels. */
const where = (a) => { const x = a.x + (a.out?.x || 0); const y = a.y + (a.out?.y || 0); return [x, a.sand ? sandRow(x, y) - a.tall : y]; };
const hintNow = (animals, homes = []) => coveHint({ animals: animals.length, homes: homes.filter((h) => h.look === 'color' && guests(animals, h.id).length).length, stirred: S.stirred, night: shownNight(), bed: bedtime(), jelly: animals.some((a) => awake(a.id)) });

/** The screen's HTML. */
export function viewCove(kid) {
  const here = (id) => artHere(kid, id) === true; const cast = coveCast(kid, PAGES, here); const homes = coveHomes(kid, PAGES, here, onRack(kid)); const strip = stripOf(kid, PAGES, here, 'reef');
  const tile = (t) => `<button class="pv-tile${t.alive ? ' on' : ''}" data-pv-tile="${esc(t.id)}"${t.away ? ' data-away="1"' : ''} aria-label="${esc(pageFor(t.id).name)}${t.alive ? '' : ': not alive yet'}"></button>`;
  return `
    <div class="screen preserve cove" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="preserve-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>🌊 Coral Cove</b><small>${esc(kid.name)}'s ocean</small></div>
        <button class="btn ghost pv-go" data-action="cove-up">🌿 Oak Hollow</button>
      </header>
      <div class="pv-wrap"><div id="craft-cove" class="pv-stage" data-cast="${esc([...cast.map((p) => p.id), ...homes.map((h) => `${h.id}:${h.look}`)].join(','))}"></div><button class="pv-all" type="button" aria-label="See everyone in Coral Cove">Everyone</button></div>
      ${cast.length ? '' : `<p class="pv-empty">${esc(COVE_EMPTY)}</p>`}
      <section class="pv-who" aria-label="Who lives here">
        <p class="pv-hint" aria-live="polite">${esc(hintNow(cast, homes))}</p>
        <p class="pv-count">${esc(strip.line)}</p>
        <div class="pv-tiles">${strip.tiles.map(tile).join('')}</div>
      </section>
    </div>`;
}

/** The kid comes down here: new dice, and the hint about stirring again. */
export function enterCove() { leaveCove(); S.salt = Math.floor(Math.random() * 1e6); S.stirred = false; S.told = false; S.said = ''; S.view = null; }

/** The screen was left: the loop stops and the card closes. */
export function leaveCove() {
  if (S.raf) cancelAnimationFrame(S.raf); closeCard(); clearTimeout(S.down?.timer);
  Object.assign(S, { on: false, raf: 0, el: null, cv: null, animals: [], homes: [], pending: null, trail: [], down: null, stir: false, tail: null, bubbles: [], shoo: null, hint: null });
}

/** After a redraw of the app: the panel is built once for its new stage. */
export function mountCove(root) {
  const el = root.querySelector('#craft-cove'); if (!el) { if (S.on) leaveCove(); return; }
  if (!el.dataset.live) { el.dataset.live = '1'; build(el); }
}

function build(el) {
  const kid = kidById(ui.kidId); if (!kid) return;
  if (S.raf) cancelAnimationFrame(S.raf);
  const card = S.kidId === kid.id ? S.card : null; closeCard(); const was = new Map(S.kidId === kid.id ? S.animals.map((a) => [a.id, a]) : []);
  Object.assign(S, { on: true, raf: 0, last: 0, kidId: kid.id, el, dirty: true, pending: null, down: null, stir: false, tail: null, bed: bedtime(), seed: 1 + (brainSeed(kid.id, today()) % 50) });
  const cast = coveCast(kid, PAGES, (id) => Boolean(heldArt(kid.id, id))); const ids = cast.map((p) => p.id); const seedOf = (id) => brainSeed(kid.id, id, S.salt);
  const next = new Map(S.homes.map((h) => [h.id, h.next]));
  S.homes = coveHomes(kid, PAGES, (id) => Boolean(heldArt(kid.id, id)), onRack(kid)).map((h) => settle(h, homePicture(kid, h), next.get(h.id))).filter(Boolean);
  S.animals = cast.map((p) => {
    const old = was.get(p.id); const set = puppetOf(kid, p.id); if (!set) return null;
    if (old && old.set === set) { const q = watersOf(p.id, old.w, old.h, seedOf(p.id), ids); const d = q.x - old.x; old.room = q.room.map((v) => v + d); if (old.visit && !(old.visit.h = S.homes.find((h) => h.id === old.visit.h.id && h.look === 'color'))) old.visit = null; return old; }   // drawn again (another picture arrived): it swims on from where it was, and makes room
    const L = set.live; const [w, h] = bodyIn(p.id, L); const seed = seedOf(p.id);
    const { tall, face } = faceOf(L);
    return { id: p.id, t: set.t, home: p.home, set, live: L, w, h, tall, face, visit: null, hurry: 0, ...watersOf(p.id, w, h, seed, ids), brain: brainOf(L, seed), out: null, asleep: false, poke: false, want: null, box: null, hit: null, tile: canvasOf(1, 1), glow: null };
  }).filter(Boolean);
  for (const a of S.animals) a.asleep = sleepsNow(a);
  if (S.bed) tuckIn();   // already in bed
  const box = document.createElement('div'); box.className = 'pv-box';
  S.cv = canvasOf(COVE.W, COVE.H); S.cv.className = 'pv-canvas';
  S.cv.setAttribute('aria-label', `Coral Cove: ${S.animals.length ? S.animals.map((a) => pageFor(a.id).name).join(', ') : 'nobody lives here yet'}${S.homes.some((h) => h.look === 'color') ? `. Homes: ${S.homes.filter((h) => h.look === 'color').map((h) => pageFor(h.id).name).join(', ')}` : ''}`);
  box.append(S.cv); el.replaceChildren(box);
  const all = el.parentElement.querySelector('.pv-all'); if (all) all.onclick = (e) => { e.stopPropagation(); sounds.tap(); seeAll(!S.view.wide); };
  paintLayers();
  // the first look: where the kid left it this session, else their newest animal, else the reef; again as pictures arrive, until the view is moved
  const fresh = !S.view; if (fresh) S.view = { x: 0, wide: false, auto: true };
  layout();
  if (S.view.auto) { const n = newestOf(kid, S.animals); S.view.x = S.kept.get(kid.id) ?? leftFor(n ? n.x : COVE.homes[1].x, span(), COVE.W); }
  scrollView(S.view.x); edges();
  el.addEventListener('scroll', () => { if (S.view && !S.view.wide) { if (Math.abs(el.scrollLeft - S.view.at) > 1) S.view.auto = false; S.view.x = el.scrollLeft / S.k; S.kept.set(S.kidId, S.view.x); } edges(); }, { passive: true });
  listen(S.cv); fillStrip(kid);
  if (card && S.animals.some((a) => a.id === card)) openCard(card);
  S.raf = requestAnimationFrame(frame);
}

/** The painted canvases for now, by day or by night. */
function paintLayers() {
  S.night = shownNight(); const n = S.night; const all = (N, make) => Array.from({ length: N }, (_, i) => { let cv = null; return () => (cv ||= frameCanvas(make(i))); });   // each made when first drawn
  S.layers = { back: frameCanvas({ w: COVE.W, h: COVE.H, data: covePixels(n) }), shafts: [0, 1].map((k) => frameCanvas(shaftPixels(n, k))), kelp: all(KELP_STEPS, (i) => kelpPixels(n, i)), front: all(KELP_STEPS, (i) => kelpPixels(n, i, true)), surf: all(SURF_STEPS, (i) => surfPixels(n, i)), net: all(NET_STEPS, (i) => netPixels(n, i)) };
  for (const a of S.animals) a.glow = null;
  for (const h of S.homes) h.dark = null;
  S.dirty = true;
}

// ---------- the view ----------

const span = () => (S.el && S.k ? S.el.clientWidth / S.k : COVE.view);
/** The canvas grown to whole device pixels, as Oak Hollow's (craftpreserve.js layout): about COVE.view across on a tablet, 2 CSS px a pixel on a phone; everyone at once: all of it. */
function layout() {
  if (!S.cv) return;
  const dpr = win.devicePixelRatio || 1; const scr = S.el.closest('.screen'); const least = Math.max(1, Math.round(2 * dpr)); const most = win.innerWidth <= 700 ? least : Math.max(least, Math.round(3 * dpr));
  const q = Math.max(least, Math.min(most, Math.floor((((scr?.clientWidth || win.innerWidth) - 6) * dpr) / COVE.view))); S.k = q / dpr; const wide = S.view.wide; let { k } = S;
  if (wide) { const cs = win.getComputedStyle(scr); const inside = scr.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 6; const fit = Math.floor((inside * dpr) / COVE.W); k = fit >= 1 ? Math.min(fit, Math.max(1, Math.floor(q / 2))) / dpr : Math.floor(inside) / COVE.W; }
  const box = S.cv.parentElement; box.style.width = `${Math.ceil(COVE.W * k)}px`; box.style.height = `${Math.ceil(COVE.H * k)}px`;
  Object.assign(S.cv.style, { width: `${COVE.W}px`, height: `${COVE.H}px`, transform: `scale(${k})` });
  S.el.parentElement.classList.toggle('wide', wide);
  const b = S.el.parentElement.querySelector('.pv-all');
  if (b && b.dataset.wide !== String(wide)) { b.dataset.wide = String(wide); b.replaceChildren(spriteCanvas(13, 9, wide ? paintBackIcon : allIcon('#8fdcdf', '#3e97ba', ['#e88a50', '#f4da82', '#de7494']), 2), wide ? 'Back' : 'Everyone'); b.setAttribute('aria-label', wide ? 'Back up close' : 'See everyone in Coral Cove'); }
}
function scrollView(x) { if (S.view.wide) return; S.el.scrollLeft = Math.max(0, x * S.k); S.view.at = S.el.scrollLeft; S.view.x = S.view.at / S.k; }
function edges() { const w = S.el?.parentElement; if (!w) return; w.classList.toggle('fade-l', S.el.scrollLeft > 2); w.classList.toggle('fade-r', S.el.scrollLeft + S.el.clientWidth < S.el.scrollWidth - 2); }
function seeAll(on, x = null) {
  if (S.view.wide === on) return;
  const back = x == null ? S.view.x : leftFor(x, span(), COVE.W); S.view.wide = on; S.view.auto = false; endStir(); layout();
  if (on) { S.el.scrollLeft = 0; say('Here is everyone! Tap a place to go there.', 6000); } else { S.said = ''; scrollView(back); }
  edges(); S.dirty = true;
}
win?.addEventListener('resize', () => { if (!S.on) return; const { x } = S.view; layout(); scrollView(x); edges(); });

// ---------- the loop ----------

function frame(now) {
  S.raf = 0; if (!S.cv?.isConnected) { leaveCove(); return; }
  const dt = S.last ? Math.min(0.25, (now - S.last) / 1000) : 0; S.last = now; S.t = now / 1000;
  if (!S.checked || now - S.checked > 1000 || now < S.checked) { S.checked = now; if (shownNight() !== S.night) paintLayers(); const bed = bedtime(); if (bed && !S.bed) for (const h of S.homes) { const a = h.look === 'color' && sleeperOf(S.animals, h.id); if (a && free(a) && !visitorOf(h)) goHome(a, h); } S.bed = bed; for (const a of S.animals) a.asleep = sleepsNow(a); showHint(); }
  followTrail(now);
  for (const a of S.animals) {
    visitStep(a, now); const v = a.visit;
    const tail = S.tail?.a === a; const sea = v ? { room: [-a.x, COVE.W - a.x], depth: [-a.y, COVE.H - a.y], haste: 1.5 } : tail ? { room: [-a.x, COVE.W - a.x], depth: a.sand ? a.depth : [-a.y, COVE.H - a.y], haste: 1.6 + Math.min(2.4, (S.trail.length - 1 - S.tail.i) / 12) } : { room: a.room, depth: a.depth, haste: now < a.hurry ? 1.8 : 1 };   // on a trail it leaves its own water, faster the farther behind it is
    const out = a.brain.update(dt, { travels: S.card !== a.id && v?.phase !== 'stay', asleep: a.asleep, poke: a.poke, want: a.want, now: Boolean(a.want), ...sea });
    a.poke = false; a.want = null; if (out.ticks) { a.out = out; S.dirty = true; }
  }
  const step = Math.floor(now / 83); if (step !== S.tick) { S.tick = step; S.dirty = true; if (step % 6 === 0) { makeWay(); homeTime(now); } drift(step); }
  const p = S.pending;
  if (p) { const a = S.animals.find((b) => b.id === p.id); const reacts = a && ['happy', 'startle'].includes(a.out?.act); if (!a) S.pending = null; else if ((reacts && now - p.at > 350) || now - p.at > 900) { S.pending = null; openCard(a.id); } }
  if (S.dirty && now - S.drawn >= 38) { S.drawn = now; draw(); }   // while a finger stirs, up to 25 times a second
  S.raf = requestAnimationFrame(frame);
}

/** Whoever is in another's way swims elsewhere, and so does whoever is before the home that someone is going to. The one that is far behind them all is in nobody's way. */
function makeWay() {
  const list = S.animals.filter((a) => a.out && !a.far).map((a) => { const [x, y] = where(a); const to = a.visit ? [a.visit.at[0] - a.x, a.visit.at[1] - a.y] : a.brain.to || [a.out.x, a.out.y]; return { id: a.id, x, y, w: a.w, h: a.h, to: [a.x + to[0], a.sand ? y : a.y + to[1]], room: a.room.map((v) => v + a.x), depth: a.sand ? [y, y] : a.depth.map((v) => v + a.y), still: a.asleep || Boolean(a.visit) || S.tail?.a === a || S.card === a.id }; });
  for (const m of apart(list)) { const a = S.animals.find((b) => b.id === m.id); a.hurry = performance.now() + 3000; a.brain.steer(m.to[0] - a.x, a.sand ? a.out.y : m.to[1] - a.y); if (['hang', 'nibble', 'bubbles', 'waggle'].includes(a.out.act)) a.want = 'cruise'; }
}

/** Loose bubbles rise and a few more start at the reef and by the wall. */
function drift(step) {
  S.bubbles = S.bubbles.filter((b) => { b.y -= b.v; b.a += 1; return b.y > COVE.surface + 3; });
  for (const [x, every] of [[438, 23], [662, 31], [906, 41]]) if (step % every < 9 && step % 3 === 0) S.bubbles.push({ x: x + (step % 5), y: sandTop(x) - 4, v: 1.1 + (step % 4) * 0.12, r: 1 + (step % 4), a: step % 20 });
}

// ---------- going home ----------

/** A home with its picture stood on the sand, or null when it has none. */
function settle(h, art, next) {
  return art && { ...h, art, ...standAt(h, art), dark: null, dim: 0, next: next ?? performance.now() + 6000 + Math.random() * 14000 };
}
/** The home an animal is in now (from its gate on), or null. */
const insideOf = (a) => (a.visit && a.visit.phase !== 'to' ? a.visit.h : null);
const visitorOf = (h) => S.animals.find((a) => a.visit?.h === h) || null;
/** The screen opens at bedtime (or another picture arrives): in each home its sleeper is in bed already, and whoever slept there before it was known is back at its own place. */
function tuckIn() {
  for (const h of S.homes) {
    const a = h.look === 'color' ? sleeperOf(S.animals, h.id) : null; if (!a || a.visit) continue;
    for (const b of S.animals) if (b.visit?.h === h) { b.visit = null; Object.assign(b.brain, { x: 0, y: 0 }); }
    a.visit = { h, phase: 'stay', since: 0, until: 0, ...wayIn(h, a) }; Object.assign(a.brain, { x: a.visit.at[0] - a.x, y: a.visit.at[1] - a.y, facing: a.visit.turn });
  }
}
/** It sleeps at bedtime; one on its way home gets there first. */
const sleepsNow = (a) => S.bed && !awake(a.id) && (!a.visit || a.visit.phase === 'stay');
const free = (a) => !a.asleep && !a.visit && S.tail?.a !== a && S.card !== a.id && S.pending?.id !== a.id;
const goHome = (a, h) => { a.visit = { h, phase: 'to', since: performance.now(), until: 0, ...wayIn(h, { ...a, x: where(a)[0] }) }; };

/** Now and then someone goes home by day, one at a time in each. */
function homeTime(now) {
  if (S.bed) return;
  for (const h of S.homes) if (h.look === 'color' && now > h.next) { h.next = now + 25000 + Math.random() * 35000; const list = guests(S.animals, h.id).filter(free); if (list.length && !visitorOf(h)) goHome(list[Math.floor(Math.random() * list.length)], h); }
}

/** Each frame of a visit: to the gate, level in, a while there, and out again. */
function visitStep(a, now) {
  const v = a.visit; if (!v || a.asleep) return; if (S.tail?.a === a) { a.visit = null; return; } if (S.card === a.id) { v.since = now; return; }
  const phase = (p) => { v.phase = p; v.since = now; };
  if (v.phase === 'stay') { if (now < v.until) return; phase('out'); }
  const [x, y] = where(a); const late = now - v.since > 14000; const side = Math.sign(v.gate[0] - v.at[0]) || 1; let to = v.gate;
  if (v.phase === 'to') { if (late) { a.visit = null; return; } if (Math.abs(x - to[0]) < 9 && Math.abs(y - to[1]) < 5) phase('in'); }
  if (v.phase === 'in') { to = [v.at[0] - side * 12, v.at[1]]; if ((x - v.at[0]) * side <= 1 || late) { phase('stay'); v.until = now + 6000 + Math.random() * 4000; a.want = v.glad ? 'happy' : 'hang'; return; } }   // aims past the place, so it does not turn off just before it
  if (v.phase === 'out') { to = v.exit; if (Math.abs(x - to[0]) < 9 || late) { a.visit = null; v.h.next = now + 25000 + Math.random() * 35000; return; } }
  a.brain.steer(to[0] - a.x, to[1] - a.y); if (!GOING.includes(a.out?.act)) a.want = 'cruise';
}
const GOING = ['cruise', 'turn', 'glide', 'dart'];

/** A home was tapped: whoever is in it comes out, else the nearest one that lives there swims in; else a line says why nobody does. */
function tapHome(h) {
  sounds.tap(); const list = S.animals; const name = pageFor(h.id).name; const v = visitorOf(h)?.visit;
  if (h.look === 'color' && v) { const a = visitorOf(h); if (a.asleep) say(homeLine(h, name, list, true)); else if (v.phase === 'stay') { v.until = 0; say(`Out comes the ${nameOf(a.id)}!`); } return; }
  const near = h.look === 'color' ? guests(list, h.id).filter(free).sort((a, b) => Math.abs(where(a)[0] - h.x) - Math.abs(where(b)[0] - h.x))[0] : null;
  if (near) { goHome(near, h); near.visit.glad = true; say(`The ${nameOf(near.id)} is swimming home.`); return; }
  const line = homeLine(h, name, list, guests(list, h.id).every((a) => a.asleep)); if (line) say(line, 5000);
}

// ---------- drawing ----------

function draw() {
  S.dirty = false; const cx = S.cv.getContext('2d'); cx.imageSmoothingEnabled = false; const { layers: Y, night } = S; const t = S.t || 0;
  const put = (x, y, c, w = 1, h = 1) => { cx.fillStyle = c; cx.fillRect(x, y, w, h); };
  cx.drawImage(Y.back, 0, 0);
  cx.drawImage(Y.net[Math.floor(t * 5) % NET_STEPS](), 0, 0, COVE.W, NET_H, 0, NET_TOP, COVE.W, NET_H);
  Y.shafts.forEach((g, k) => { cx.globalAlpha = 0.55 + 0.45 * Math.sin(t / 3.4 + k * Math.PI); cx.drawImage(g, 0, 0, COVE.W, SHAFT_H, 0, 0, COVE.W, SHAFT_H); }); cx.globalAlpha = 1;
  const f = schoolAt(S.seed, t, S.shoo); paintSchool(put, night, f.x, f.y, t, { face: f.face, wide: f.wide });
  const sway = Math.floor(t * 4) % KELP_STEPS; cx.drawImage(Y.kelp[sway](), 0, 0, KELP_BOX.w, KELP_BOX.h, 0, 0, KELP_BOX.w, KELP_BOX.h);
  for (const a of S.animals) if (a.out) { const [x, y] = where(a); if (a.sand) sandShadow(put, night, x, 0, a.w * 0.5, y + a.tall); else sandShadow(put, night, x, sandTop(clamp(Math.round(x), 0, COVE.W - 1)) - y - a.h / 2, a.w * 0.36); }
  lightTrail(cx);
  const order = [...S.animals].sort((a, b) => (b.far - a.far) || (a.sand - b.sand) || (b.w * b.h - a.w * a.h));   // the big ones at the back, the one on the sand in front
  for (const a of order) if (a.far) drawAnimal(cx, put, a);
  for (const h of S.homes) drawHome(cx, put, h);
  for (const a of order) if (!a.far && !insideOf(a)) drawAnimal(cx, put, a);
  for (const b of S.bubbles) paintBubble(put, night, b.x + 1.6 * Math.sin(b.a / 5 + b.x), b.y, b.r);
  drawTrail(put);
  cx.drawImage(Y.front[sway](), 0, 0, KELP_BOX.w, KELP_BOX.h, 0, 0, KELP_BOX.w, KELP_BOX.h);
  cx.drawImage(Y.surf[Math.floor(t * 5) % SURF_STEPS](), 0, 0, COVE.W, SURF_H, 0, 0, COVE.W, SURF_H);
}

/** An animal's frame with a pale edge one pixel wide all round, so its own colors never melt into the water. */
function edged(f, rgb, alpha) {
  const { w, h, data } = f; const out = new Uint8ClampedArray(data);
  for (let y = 0, i = 0; y < h; y += 1) for (let x = 0; x < w; x += 1, i += 1) {
    if (data[4 * i + 3]) continue;
    if ((x && data[4 * i - 1]) || (x < w - 1 && data[4 * i + 7]) || (y && data[4 * (i - w) + 3]) || (y < h - 1 && data[4 * (i + w) + 3])) { out[4 * i] = rgb[0]; out[4 * i + 1] = rgb[1]; out[4 * i + 2] = rgb[2]; out[4 * i + 3] = alpha; }
  }
  return out;
}

/** A soft round light of color c ([r, g, b]) as a canvas r pixels each way, in a few steps like the rest of the painting; it is laid on by adding. */
function lightOf(r, c, most, steps = 9) {
  const cv = canvasOf(r * 2, r * 2); const g = cv.getContext('2d');
  for (let y = 0; y < r * 2; y += 1) for (let x = 0; x < r * 2; x += 1) { const u = 1 - Math.hypot(x + 0.5 - r, y + 0.5 - r) / r; const s = u > 0 ? Math.floor(u * u * steps + ((x ^ y) & 1) * 0.5) / steps : 0; if (s) { g.fillStyle = `rgba(${c.join(',')},${(most * s).toFixed(3)})`; g.fillRect(x, y, 1, 1); } }
  return cv;
}
const shine = (cx, light, x, y, a) => { cx.globalAlpha = a; cx.globalCompositeOperation = 'lighter'; cx.drawImage(light, Math.round(x) - (light.width >> 1), Math.round(y) - (light.height >> 1)); cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1; };
/** The light round an animal that glows, in the most used of the kid's bright colors. */
function glowOf(a) {
  const count = new Map(); const d = drawLive(a.live).data; const ends = (r, g, b) => [Math.max(r, g, b), Math.min(r, g, b)];
  for (let i = 0; i < d.length; i += 4) { const [hi, lo] = ends(d[i], d[i + 1], d[i + 2]); if (d[i + 3] && hi > 110) { const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; count.set(k, (count.get(k) || 0) + 1 + (hi - lo) / 60); } }
  const top = [...count].sort((u, v) => v[1] - u[1])[0]?.[0] ?? 0x8fd8ff; const c = [top >> 16, (top >> 8) & 255, top & 255]; const lo = Math.min(...c) * 0.6; const k = 255 / (Math.max(...c) - lo);
  return lightOf(66, c.map((v) => Math.round((v - lo) * k)), 0.62);
}

/** A home on the sand with whoever is in it: among its parts, or behind it, in a cave shown through the opening. */
function drawHome(cx, put, h) {
  const [X, Y] = h.org; const dim = (cv) => cv && frameCanvas({ w: cv.width, h: cv.height, data: nightTint(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, 0.34) });
  if (h.look === 'color') sandShadow(put, S.night, h.x, 0, (h.box[2] - h.box[0]) * 0.52, h.y - 1);
  const art = S.night && h.look === 'color' ? (h.dark ||= { cv: dim(h.art.cv), front: dim(h.art.front) }) : h.art; const inside = S.animals.filter((a) => insideOf(a) === h);
  h.dim += ((inside.length ? 1 : 0) - h.dim) * 0.15; if (h.dim < 0.02) h.dim = 0;   // with someone in it a home steps back into the water a little, so they stand out from it, whatever its colors
  const back = (c, g) => { if (!c) return; cx.drawImage(c, X, Y); if (h.dim) { cx.globalAlpha = 0.28 * h.dim; cx.drawImage((h.art[g] ||= shadeOf(c))[S.night ? 1 : 0], X, Y); cx.globalAlpha = 1; } };
  if (h.way !== 'among') for (const a of inside) drawAnimal(cx, put, a);
  back(art.cv, 'veil');
  if (h.way === 'among') for (const a of inside) drawAnimal(cx, put, a); else if (h.open) inCave(cx, h, inside);
  if (art.front) { if (h.way === 'among') cx.drawImage(art.front, X, Y); else back(art.front, 'veilFront'); }
}
/** A picture's shape in the water's color, by day and by night. */
const shadeOf = (cv) => ['#4a9fbf', '#142a54'].map((c) => { const o = canvasOf(cv.width, cv.height); const g = o.getContext('2d'); g.drawImage(cv, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = c; g.fillRect(0, 0, o.width, o.height); return o; });
/** A cave with someone in it: dark, and what shows of them through the opening. */
function inCave(cx, h, inside) {
  if (!h.dim) return; const o = h.art.open; const [x, y] = h.open;
  if (!h.hole) { const d = new Uint8ClampedArray(4 * o.w * o.h); o.on.forEach((v, i) => { if (v) d[4 * i + 3] = 255; }); h.hole = frameCanvas({ w: o.w, h: o.h, data: d }); h.pane = canvasOf(o.w, o.h); }
  const g = h.pane.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(h.hole, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = S.night ? '#0d1a38' : '#1f3550'; g.fillRect(0, 0, o.w, o.h); cx.globalAlpha = 0.85 * h.dim; cx.drawImage(h.pane, x, y); cx.globalAlpha = 1;
  for (const a of inside) if (a.hit) { g.globalCompositeOperation = 'copy'; g.drawImage(h.hole, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(a.tile, a.hit.X - x, a.hit.Y - y); cx.drawImage(h.pane, x, y); }
}
/** Does what is drawn of an animal show at panel pixel (x, y), or is its home over it? */
function shows(a, x, y) {
  const h = insideOf(a); if (!h) return true; const u = Math.floor(x) - h.org[0]; const v = Math.floor(y) - h.org[1]; const { w, on } = h.art.solid; const over = u >= 0 && v >= 0 && u < w && on[v * w + u] > 0;
  if (h.way === 'among' || !over) return true; const o = h.art.open; if (h.way !== 'cave' || !o) return false;
  const p = u - o.x0; const q = v - o.y0; return p >= 0 && q >= 0 && p < o.w && q < o.h && o.on[q * o.w + p] > 0;
}

function drawAnimal(cx, put, a) {
  const { out, live: L } = a; if (!out) return;
  const f = drawLive(L, out.pose); const glows = S.night && awake(a.id); const [mx, my] = where(a); const X = mx - f.anchor[0]; const Y = my + a.tall - f.anchor[1];
  if (glows) shine(cx, a.glow ||= glowOf(a), mx, my, 0.8 + 0.2 * Math.sin((S.t || 0) * 1.4));
  const dim = S.night && !glows ? 0.2 : 0; const pale = (d, k = 1) => edged({ w: f.w, h: f.h, data: d }, S.night ? [92, 142, 206] : [206, 244, 240], k * (S.night ? 130 : 165)); let data = pale(dim ? nightTint(f.data, dim) : f.data, insideOf(a) ? 1.4 : 1); if (insideOf(a)) data = pale(data);   // twice as wide in a home
  if (a.tile.width !== f.w || a.tile.height !== f.h) { a.tile.width = f.w; a.tile.height = f.h; }
  a.tile.getContext('2d').putImageData(new ImageData(data, f.w, f.h), 0, 0); cx.drawImage(a.tile, X, Y);
  const sp = fxPixels(L, out.pose); for (let i = 0; i < sp.length; i += 5) put(X + sp[i], Y + sp[i + 1], `rgb(${sp[i + 2]},${sp[i + 3]},${sp[i + 4]})`);   // hearts, z's, bubbles
  const most = Math.ceil(32 / (S.k || 1)); const w = Math.max(most, a.w + 4); const h = Math.max(most, a.h + 4);
  a.hit = { X, Y, w: f.w, h: f.h, data: f.data }; a.box = [Math.round(mx - w / 2), Math.round(my - h / 2), w, h];
}

/** The light of the stirred spots, behind the animals: a pale ribbon that rises a little, or after dark a glowing one that hangs where the finger went. */
function lightTrail(cx) {
  const now = performance.now(); if (!S.tail) S.trail = S.trail.filter((p) => now - p.t < STIR_MS); if (!S.trail.length) return;
  const n = S.night; S.sparks[n ? 1 : 0] ||= n ? [lightOf(16, [30, 190, 180], 0.34, 5), lightOf(7, [90, 255, 220], 0.75, 4)] : [lightOf(13, [150, 210, 190], 0.32, 4), lightOf(6, [190, 230, 215], 0.4, 3)]; const [wide, core] = S.sparks[n ? 1 : 0];
  for (const p of S.trail) { const u = (now - p.t) / STIR_MS; if (u < 1) { shine(cx, wide, p.x, p.y - (n ? 0 : 8 * u), 0.55 * (1 - u) ** 1.1); shine(cx, core, p.x, p.y - (n ? 0 : 8 * u), 0.6 * (1 - u) ** (n ? 1.1 : 1.8)); } }
  if (S.stir && n) { const p = S.trail[S.trail.length - 1]; shine(cx, wide, p.x, p.y, 0.9); shine(cx, core, p.x, p.y, 1); }
}
/** And over the animals the bubbles that spread and rise from them, after dark sparks, with a big bubble at the finger. */
function drawTrail(put) {
  const now = performance.now(); const age = (p) => (now - p.t) / STIR_MS; const n = S.night;
  let i = 0;
  for (const p of S.trail) {
    i += 1; const u = age(p); if (u >= 1) continue; const wob = Math.sin(p.x + u * 9); const a = Math.min(1, 1.7 * (1 - u)); const side = ((i * 7) % 13) - 6;
    if (n) { paintSparkle(put, p.x + side * 0.6, p.y + ((i * 11) % 9) - 4 + 3 * u, a); paintSparkle(put, p.x - side + wob, p.y + ((i * 3) % 15) - 7 - 5 * u, a * 0.8); if (i % 4 === 0) paintBubble(put, true, p.x + 2 * wob, p.y - 40 * u, 2 + (i % 3), 1 - u); } else {
      const up = 34 * u ** 1.3 * (0.6 + ((i * 5) % 7) / 9); paintBubble(put, false, p.x - 2 + side * (0.4 + 0.8 * u) + 1.5 * wob, p.y - 2 - up, [4, 2, 3, 6, 2, 4, 3][i % 7], a); if (i % 2) paintBubble(put, false, p.x - side * (0.7 + u), p.y + ((i * 3) % 7) - 3 - up * 0.7, 1 + (i % 2), a * 0.9);
    }
  }
  if (S.stir) { const p = S.trail[S.trail.length - 1]; const r = 8 + (Math.floor(now / 160) % 2); paintBubble(put, n, p.x - r / 2, p.y - r / 2, r); }
}

// ---------- fingers ----------

const at = (e) => { const r = S.cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * COVE.W, ((e.clientY - r.top) / r.height) * COVE.H]; };

function listen(cv) {
  cv.addEventListener('click', onTap); cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
  for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, onUp);
  cv.addEventListener('touchmove', (e) => { if (S.stir && e.cancelable) e.preventDefault(); }, { passive: false });   // while it stirs the finger does not pan
  cv.addEventListener('contextmenu', (e) => e.preventDefault());   // a held finger is for stirring
}

function onDown(e) {
  if (S.card || S.view.wide || (e.pointerType === 'mouse' && e.button)) return;
  clearTimeout(S.down?.timer); const d = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, pan: e.pointerType === 'mouse' ? S.el.scrollLeft : null, p: at(e) };
  d.timer = setTimeout(() => { if (S.down === d && d.far <= 8) startStir(d); }, HOLD_MS); S.down = d;
  if (d.pan != null) try { S.cv.setPointerCapture(e.pointerId); } catch { /* a pointer the page cannot hold */ }
}
function onMove(e) {
  const d = S.down; if (!d || d.id !== e.pointerId) return; d.far = Math.max(d.far, Math.hypot(e.clientX - d.x, e.clientY - d.y));
  if (S.stir) { const [x, y] = at(e); if (stirAt(S.trail, x, clamp(y, COVE.surface + 6, COVE.H - 4), performance.now())) S.dirty = true; return; }
  if (d.far > 8) clearTimeout(d.timer);
  if (d.pan != null && d.far > 3) { S.el.classList.add('panning'); S.el.scrollLeft = d.pan - (e.clientX - d.x); }
}
function onUp() {
  const d = S.down; if (!d) return; if (S.stir || d.far > 10) S.panned = performance.now();   // the click that ends a drag is not a tap
  clearTimeout(d.timer); S.el?.classList.remove('panning'); S.down = null; endStir();
}

/** The finger was held: from now it stirs. */
function startStir(d) {
  S.stir = true; S.view.auto = false; const first = !S.stirred; S.stirred = true; sounds.plop(); S.trail = S.trail.filter((p) => performance.now() - p.t < STIR_MS);
  const [x, y] = d.p; for (let i = 0; i < 4; i += 1) S.trail.push({ x: x + 6 * Math.cos(i * 1.6), y: y + 6 * Math.sin(i * 1.6), t: performance.now() });
  try { S.cv.setPointerCapture(d.id); } catch { /* a pointer the page cannot hold */ }
  const kid = kidById(S.kidId); const list = S.animals.map((a) => ({ a, x: where(a)[0], y: where(a)[1], still: a.asleep || Boolean(insideOf(a)) }));
  if (!list.some((a) => !a.still)) { if (first) showHint(); return; }
  if (!rewardsOpen(state, kid, today()).open) { if (!S.told) { S.told = true; say("Finish today's chores and someone will follow your bubbles!", 5000); } return; }
  const who = whoFollows(list, x, y)?.a; if (!who) return;
  S.tail = { a: who, i: S.trail.length - 1, since: performance.now() }; say(`The ${nameOf(who.id)} is following you!`, 3500);
}
function endStir() { if (S.stir) S.dirty = true; S.stir = false; }

/** Whoever follows the trail heads for its next spot; at its end it is happy for a moment. */
function followTrail(now) {
  const f = S.tail; if (!f) return; const { a } = f; const last = S.trail.length - 1;
  if (a.asleep || last < 0 || now - f.since > 20000) { S.tail = null; return; }
  const [x, y] = where(a); const far = (i) => { const q = watersReach(a, S.trail[i]); return Math.hypot(q[0] - x, q[1] - y); };
  f.i = Math.min(f.i, last); while (f.i < last && far(f.i) < 34) f.i += 1;   // always a little ahead of it, so it does not slow down at each spot
  if (f.i === last && !S.stir && far(last) < 14) { S.tail = null; a.want = 'happy'; return; }
  const to = watersReach(a, S.trail[f.i]); a.brain.steer(to[0] - a.x, a.sand ? a.out.y : to[1] - a.y); if (!GOING.includes(a.out?.act)) a.want = 'cruise';
}
/** The spot nearest to p that the whole animal fits at, over the sand and under the surface; for one on the sand the one under it. */
function watersReach(a, p) { const hw = a.w / 2 + 2; const hh = a.h / 2 + 1; const x = clamp(p.x, hw, COVE.W - hw); if (a.sand) return [x, where(a)[1]]; return [x, clamp(p.y, COVE.top + hh, sandTop(Math.round(x)) + 6 - hh)]; }

const nameOf = (id) => pageFor(id).name.toLowerCase();

function onTap(e) {
  if (S.card || (S.panned && performance.now() - S.panned < 400)) { S.panned = 0; return; }
  const [x, y] = at(e); if (S.view.wide) { sounds.tap(); seeAll(false, x); return; }
  const pick = tapPick(x, y, [...S.animals].filter((a) => a.hit && shows(a, x, y)).sort((a, b) => (a.far - b.far) || a.w * a.h - b.w * b.h), S.homes.map((h) => ({ h, hit: { ...h.art.solid, X: h.org[0], Y: h.org[1] } })));
  if (pick?.kind === 'home') { tapHome(pick.item.h); return; }
  if (pick) { sounds.tap(); pick.item.poke = true; S.pending = { id: pick.item.id, at: performance.now() }; return; }
  const [sx, sy, sw, sh] = COVE.buoy.sign; if (x >= sx - 4 && x < sx + sw + 4 && y >= sy - 6 && y < sy + sh + 6) { coveActions['cove-up'](); return; }
  const f = schoolAt(S.seed, S.t || 0, S.shoo); if (Math.abs(x - f.x) < 34 && Math.abs(y - f.y) < 20) { sounds.plop(); S.shoo = { at: S.t || 0 }; return; }
  if (y > COVE.surface + 6) { sounds.plop(); for (let i = 0; i < 3; i += 1) S.bubbles.push({ x: x - 3 + i * 3, y: y - i * 4, v: 1.2 + i * 0.2, r: 4 - i, a: i * 4 }); }   // open water: a few bubbles
}

// ---------- under the panel, and the card ----------

const say = (line, ms = 4000) => { S.said = line; S.saidUntil = performance.now() + ms; showHint(); };
function showHint() { if (!S.hint) return; const t = S.said && performance.now() < S.saidUntil ? S.said : hintNow(S.animals, S.homes); if (S.hint.textContent !== t) S.hint.textContent = t; }

function fillStrip(kid) {
  const who = S.el.closest('.screen')?.querySelector('.pv-who'); if (!who) return; S.hint = who.querySelector('.pv-hint');
  const dpr = win.devicePixelRatio || 1; const q = dpr >= 1.5 ? 2 : 1; const room = (win.innerWidth <= 700 ? [42, 36] : [64, 52]).map((v) => Math.floor((v * dpr) / q));   // every animal as big as its tile lets it be, q device pixels a pixel
  for (const b of who.querySelectorAll('[data-pv-tile]')) {
    const id = b.dataset.pvTile; const set = b.classList.contains('on') ? puppetOf(kid, id) : null; const m = partMasks(pageFor(id), LIVE_LONG); const long = Math.floor(LIVE_LONG * Math.min(room[0] / m.w, room[1] / m.h));
    const f = tilePicture(kid, id, Boolean(set), set && livePuppet(set.look, set.t, long), long); if (f) b.replaceChildren(pixelCanvas(f.data, f.w, f.h, (f.w * q + 0.5) / dpr, q));
  }
  who.onclick = (e) => {
    const b = e.target.closest('[data-pv-tile]'); if (!b) return; sounds.tap(); const id = b.dataset.pvTile;
    if (b.classList.contains('on')) { if (S.animals.some((a) => a.id === id)) { S.pending = null; openCard(id); } else if (pageFor(id).kind === 'home') say(pageFor(id).fact, 6000); } else say(coveTile(kid, pageFor(id), { away: Boolean(b.dataset.away), rack: rackPages(kid).some((p) => p.id === id) }));
  };
  showHint();
}

function openCard(id) {
  const kid = kidById(S.kidId); const set = kid && puppetOf(kid, id); const screen = S.el?.closest('.screen'); if (!set || !screen) return;
  closeCard(); S.card = id; const a = S.animals.find((b) => b.id === id); const [mx, my] = a ? where(a) : [COVE.homes[1].x, 90];
  const back = (g, cols, rows) => {   // the water round where it swims
    const w = Math.min(cols, COVE.W); const h = Math.min(rows, COVE.H - 14); g.fillStyle = S.night ? '#183159' : '#67c1d2'; g.fillRect(0, 0, cols, rows);
    g.drawImage(S.layers.back, clamp(Math.round(mx - w / 2), 0, COVE.W - w), clamp(Math.round(my - h / 2), 14, COVE.H - h), w, h, (cols - w) >> 1, rows - h, w, h);
  };
  S.player = portraitCard(screen, kid, id, set, { back, seed: brainSeed(kid.id, id, S.salt + 1), close: closeCard });
}
function closeCard() { S.player?.stop(); S.player = null; S.card = null; document.querySelectorAll('.screen.cove .pv-veil').forEach((v) => v.remove()); }

/**
 * Down into the water, or back up out of it: the water closes over the screen, foam first, with bubbles, and opens again on
 * the other place. go() changes the place, behind the water; while that takes its time the
 * water waits. Painted small and shown big, like the panel.
 */
export function dive(go, up = false) {
  sounds.splash(); if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { go(); return; }
  const k = 4; const w = Math.ceil(win.innerWidth / k); const h = Math.ceil(win.innerHeight / k); const cv = canvasOf(w, h); cv.className = 'cv-dive'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv);
  const g = cv.getContext('2d'); const put = (x, y, c, pw = 1, ph = 1) => { g.fillStyle = c; g.fillRect(x, y, pw, ph); }; const night = shownNight();
  const water = night ? ['#2b5288', '#23467a', '#1b3767', '#142a54', '#0f2145'] : ['#a6e4de', '#85d4d8', '#67c1d2', '#4eabc8', '#3e97ba']; const foam = night ? '#7fb3dc' : '#f0fffa';
  const wave = (x, t) => Math.round(3 * Math.sin(x / 13 + t * 7) + 2 * Math.sin(x / 5 - t * 5)); const bubs = Array.from({ length: 60 }, (_, i) => [(i * 61) % w, ((i * 97) % 100) / 100, [2, 4, 6, 3, 9, 4, 7][i % 7], 0.7 + ((i * 7) % 6) / 10]);
  let last = 0; let t = 0; let gone = false; const SHUT = 380; const OPEN = 520; const ALL = 950;
  const step = (now) => {
    t += last ? Math.min(50, now - last) : 0; last = now; if (t >= SHUT && !gone) { gone = true; go(); } if (t >= ALL) { cv.remove(); return; }
    // the edge that closes comes from below on the way down and from above on the way up, and the one that opens follows it
    const shut = Math.min(1, t / SHUT); const open = Math.max(0, (t - OPEN) / (ALL - OPEN)); const reach = h + 12; const lead = reach * (1 - (1 - shut) ** 1.6); const tail = reach * open ** 1.6; g.clearRect(0, 0, w, h);
    for (let x = 0; x < w; x += 1) {
      const v = wave(x, t / 1000); const y0 = up ? Math.round(tail) - 6 + v : h - Math.round(lead) + v; const y1 = up ? Math.round(lead) - 6 + v : h - Math.round(tail) + 6 + v; if (y1 <= y0) continue;
      water.forEach((c, i) => { const edge = (j) => Math.round((h * j) / 5) + (j && j < 5 ? (x >> 1) & 1 : 0); const from = Math.max(y0, edge(i)); const to = Math.min(y1, edge(i + 1)); if (to > from) put(x, from, c, 1, to - from); });
      put(x, y0, foam, 1, 2); put(x, y1 - 2, foam, 1, 2);
    }
    for (const [x, at, r, v] of bubs) { const y = h * (1.25 - at * 0.5) - (t / 1000) * v * h * 1.1; const e = wave(x, t / 1000); if (y > (up ? tail - 2 : h - lead + 4) + e && y < (up ? lead - 10 : h - tail) + e) paintBubble(put, night, x + 2 * Math.sin(t / 90 + x), y, r); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** The buttons of app.js (data-action). */
export const coveActions = {
  'cove-up': () => dive(() => { if (!ui.sea) return; ui.sea = false; leaveCove(); render(); win.scrollTo(0, 0); }, true),
};
