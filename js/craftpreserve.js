// The nature preserve, Oak Hollow, through the Craft House's back door (the `gate` station,
// crafthouse.js): the kid's colored pages that came to life, living in one painted panel
// (preserveart.js HOLLOW and paintHollow). Looking is always open.
//
// Who lives here (castOf): every page of zone 'oak' alive for the kid (craftalive.js isAlive)
// whose picture this device holds (craftstore.js; one alive on another tablet is left out), drawn
// at its size class (craftrules.js hollowLong: small 44, middle 56, large 72 pixels). Walkers and
// hoppers stand by their own home (PLACES, or the place that hides least) and roam round it, the
// pond's frog on its mud bank; the owl stands on the stump; a small bird on its home's perch, on
// the colored home or on its ghost. A home page alive here stands colored on its plot (craftrig.js
// homeFrames at HOME_LONG), its plot's sign post gone; one on the rack but not alive, or needed by an animal living here, is
// a dashed paper-white ghost of its shape (preservehome.js ghostShape: thin parts close together
// as one mass) over a pale fill; any other plot shows only its painted sign (a tap on it says what
// will grow there). Homes, animals, signs, decorations and the painted scenery an animal can stand
// behind (the old oak, the bank, the stump, the thicket: OCCLUDERS) are drawn back row first by
// their feet rows, so whatever stands in front is drawn over what stands behind. Each animal and
// home has a soft contact shadow, and at night all of them lean toward the night's blue (the owl
// half as much: it is the one awake).
//
// Under the panel, "who lives here" (preservestrip.js): a tile for each Oak Hollow page and one
// hint line. The visitor of the day (preservevisitor.js): a butterfly by day, fireflies at night.
// Under that, a button for each sibling to visit (preservevisit.js); a visit shows their Oak
// Hollow read-only ("Ben's Oak Hollow", "Back to mine"): their cards open, no tiles, no signs,
// each animal fading in as its picture arrives.
//
// Each animal has its own brain (craftlive.js LiveBrain), stepped by requestAnimationFrame at its
// own rate; the panel is drawn again when a brain has a new pose, the visitor moves or the view scrolls. The loop
// stops when the screen is left or the page is hidden. Night (nightfx.js shownNight) paints the
// night panel; from 8 PM in Denver until sunrise (bedtime) every animal sleeps except the owl
// (NIGHT_AWAKE), the robin and the monarch on their perches; a big animal lies down (craftlive.js).
// A tap goes to the animal whose own drawn pixels are under it (front to back), else a home's
// pixels, else an animal's box (preserveplay.js tapPick), so in a crowd the animal tapped gets it.
// A tap on an animal pokes it, and once it reacts its portrait card opens over the scene: the
// animal big on a crop of the painted panel (craftshow.js playStrip), its handwritten name tag, the
// page's fact, the drawn snack and "Alive since ...".
//
// The Hollow's daily life (preservelife.js rules, preservedecor.js art, preserveplay.js games): the
// shared heart row at the view's top left (a heart flies to it and pops in when a wish is granted), the kid's
// decorations at their spots (by their feet row among homes and animals; the bird house on the
// oak), today's find glinting at its spot, a wish bubble over the wishing animal (dimmed until
// today's chores are done) and a gift's bundle at its animal's feet. Pat: rubbing today's spot
// (the animal's parts under the finger, from a puppet whose colors are its parts); snack: a toss
// from the tray under the panel (a flick, or a tap aimed at the animal), which it jumps to catch. A
// decoration gift's free spots glow until one is tapped. Hide and seek: the animal dashes behind
// today's three hiding places one after another (preserveplay.js hidePlace: only a bit of it shows,
// drawn just behind the scenery's foot row, now and then it peeks out a little more);
// a tap on it pops it out, a tap elsewhere asks "Where did it go?", the third find grants the wish.
// "Copy me": the animal shows its trick, a number over each act, then three picture buttons under
// the panel; a wrong tap makes it shake its head and show it again. Under the panel a card holds
// the tray or the trick buttons, "Finds: n of 20" with every find as a silhouette (found ones in
// color) and the eight decorations. Each change is written through the rules and saved (ctx.js
// save); a visit shows only the sibling's heart row and decorations, and saves nothing.
//
// Moving in (preservehome.js): at bedtime one animal of each colored home sleeps in its doorway
// (castOf's bed: the one that fits it best), drawn between the home's back and front and only where
// it shows through the doorway's opening (a burrow, a hollow: its head and shoulders), the others
// curled up where they stand beside it; by day about once a minute (seeded) one animal of a colored
// home at a time goes and peeks out of the doorway for a few seconds; a tap on the home sends one
// there (or pops it out when it is in). One whose home is a ghost camps where it stands, turned to
// the ghost, by day the home's outline in a thought bubble (none at bedtime). A wild visitor
// (preservelife.js visitorToday; none while every page is on the rack) is a paper-white puppet of
// its page peeking from behind scenery; once today's chores are done a tap meets it (its page is
// found) and it wanders the rest of the day. Visits show moving in and sleeping, with no wishes and
// no visitor.
//
// The panel is one canvas at HOLLOW's size, grown by a CSS transform to a whole number of device
// pixels a panel pixel (as many as show about HOLLOW.view panel pixels across: up to 3 CSS px on a
// tablet, 2 on a phone, rounded to the device), never smoothed. The stage scrolls sideways over
// the rest: a finger's drag pans it natively, a mouse's drag by the code (and a finger's while a pat
// wish keeps the panel's fingers, except on the wishing animal); a soft fade at each edge that has
// more scene. Where the view starts (preserveview.js viewStart): on the wishing animal when a wish
// is open, else where the kid left it this session, else on the newest animal, else on the den;
// drawn again on the same opening, it stays where it was. The heart row is its own small canvas
// over the stage's top left corner, so it stays with the view (a heart flies to it). An open wish's
// bubble or a waiting gift out of view gets a pointer at that edge of the view (an arrow and its
// icon); a tap glides the view there (about 300 ms). Starting a game (a tap on the wish bubble, the
// snack tray with the animal out of view) glides the view to the animal; in hide and seek the view
// follows the dash. "Everyone" (the button over the stage's top right corner) shows the whole panel
// at about half the size, alive and only for looking: no wish bubble, find or hiding wild visitor;
// a tap on it goes back up close there, and the same button, "Back" then, back where the view was. Visits pan the same way and have the button.

import { ui, state, kidById, render, save, today } from './ctx.js';
import { PAGES, pageFor } from './craftpages.js';
import { partMasks, spriteFrame, PAPER } from './craftpage.js';
import { CRAFT_LOOK, HOME_LONG, LIVE_LONG, hollowLong } from './craftrules.js';
import { homeFrames } from './craftrig.js';
import { drawLive, fxPixels, LiveBrain, actsFor, actPose } from './craftlive.js';
import { loadArt, heldArt } from './craftstore.js';
import { isAlive, lookFor, extrasOf, sinceLine } from './craftalive.js';
import { livePuppet, playStrip, pixelCanvas, signRgba } from './craftshow.js';
import { spriteRgba } from './pagescan.js';
import { shownNight, isNightAt } from './nightfx.js';
import { sounds } from './fx.js';
import { HOLLOW, paintHollow, hollowPixels, SCENERY, groundShadow, nightTint, NIGHT_BLUE } from './preserveart.js';
import { stripOf, hintOf, tileLine, tilePicture, opaqueBox } from './preservestrip.js';
import { rackPages } from './craftrack.js';
import { visitorOf, butterflyAt, paintButterfly, paintFireflies, AWAY } from './preservevisitor.js';
import { visit, endVisit, startVisit, hostOf, visitRow, visitLine } from './preservevisit.js';
import { startWishes, openWish, grantWish, patSpot, findToday, takeFind, FINDS, DECOR, SPOTS, decorById, freeSpots, openGift, rewardsOpen, HEARTS_FOR_GIFT, hideRound, trickSequence, trickLength, tricksOf, trickWord, friendship, visitorToday, meetVisitor } from './preservelife.js';
import { paintDecor, decorBox, paintDecorSilhouette, VARIANTS, paintFind, paintFindSilhouette, findSize, paintWish, paintWishIcon, paintHearts, paintHeart, paintHeartPop, HEART, paintGift, paintHomeBubble, paintNumber } from './preservedecor.js';
import { partLook, partAt, rubStart, rubMove, STROKES, GRAVITY, arcAt, aimAt, flickSpeed, NEAR, CATCH, within, bonks, bounceOff, shrinkSprite, hidePlace, hideOut, hideFrame, hideMask, PEEK_MORE, copyTap, tapPick, trickPicture } from './preserveplay.js';
import { doorFrame, doorPlace, doorOpening, ghostShape, homeOutline, paperLook } from './preservehome.js';
import { GLIDE_MS, leftFor, viewStart, newestOf, sideOf, follow, glideAt } from './preserveview.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The line under an empty preserve. */
export const EMPTY_LINE = 'Color a page, then bring it to life at the camera. It will live here!';

// ---------- who lives here, and where ----------

const ROAM = { walk: 60, hop: 36, l: 30 };   // how far an animal roams either way from where it stands: a walker, a hopper by its home, a big walker
/** The front row a walker may also take, below its home's plot (castOf), when its own row is crowded. */
const FRONT_ROW = 16;
/** How far from its home's plot castOf looks for room for a walker or a hopper. */
const FAR = 150;
const ROWS = { l: 1, m: 6, s: 12 };           // an animal's feet row from its home's, by size: a big one at the back (homes and smaller animals stand over it), a small one nearest
const POND_ROW = { l: 0, m: 3, s: 5 };       // the rows in front of the pond's water (from its near edge), by size
const SIZES = ['l', 'm', 's'];               // who picks a place first
// what a place costs: a pixel from its home, and each square pixel over a sign, a home, a doorway, its home seen behind it, a decoration spot, an animal behind it or in front of it
const W8 = { far: 0.1, sign: 25, home: 0.3, door: 10, own: 3, behind: 1.2, decor: 3, big: 10, perched: 40, small: 1, back: 4, stump: 6 };
/**
 * Where each Oak Hollow animal stands by its home, from its home's plot (HOLLOW.homes): [dx, dy, left,
 * right], its feet and how far it roams each way. Chosen so the sixteen stand apart with the doorways,
 * the signs and the decoration spots in view (no two boxes overlapping by more than 15% of the
 * smaller, none over a quarter of a colored doorway, nobody in front of the stump's top; the pond's
 * heron left of its doorway, the frog right of it), and never in the pond's water. A page not
 * here takes the place by its home that hides least (castOf).
 */
export const PLACES = {
  'oak-cottontail': [-34, 8, -36, 30], 'oak-fox': [62, 4, -30, 60], 'oak-chipmunk': [108, 10, -36, 36],
  'oak-squirrel': [-66, 14, -20, 30],
  'oak-bear': [-74, 12, -30, 30], 'oak-deer': [80, 2, -20, 30],
  'oak-raccoon': [-110, 6, -40, 30], 'oak-heron': [-46, 2, -30, 20], 'oak-frog': [30, 6, -50, 12],
};
/**
 * How far an animal sleeps from its place by a colored home with a doorway: one in the doorway
 * from its place there (the heron's feet off the pond page's water lily), one beside the home from
 * where it stands (the cottontail clear of the fox's face in the den's doorway).
 */
const BED_DX = { door: { 'oak-heron': -12 }, spot: { 'oak-cottontail': -20 } };
/** A sleeping animal curls up to about half its length: the one that fits a doorway best is the widest no wider than this many doorways. */
const DOOR_FIT = 2.1;
/** How far right of the stump's middle the bird on it stands (clear of a bird on the great oak's branch). */
const STUMP_DX = 8;
/** Animals awake at bedtime: an owl is a night bird. */
export const NIGHT_AWAKE = ['oak-owl'];

const geoms = new WeakMap();
/** A page's box in the panel at its Oak Hollow size: [w, h] (craftpage.js spriteFrame, as the puppet is cut; a square that size for a page with no picture). */
function boxOf(t, long = hollowLong(t)) {
  let g = geoms.get(t); if (!g) { g = new Map(); geoms.set(t, g); }
  if (!g.has(long)) { let f = null; try { f = spriteFrame(t, long); } catch { f = null; } g.set(long, f && f.w > 0 && f.h > 0 ? [f.w, f.h] : [long, long]); }
  return g.get(long);
}
const homeGeoms = new WeakMap();
/**
 * A home page standing on its plot { x, y } at HOME_LONG, in panel pixels: { box [x0, y0, x1, y1] its
 * picture, door [x, y, width] (its floor's middle) or null, perch [x, y] or null }, placed as the
 * screen stands it (its picture's bottom middle on the plot; preservehome.js doorPlace).
 */
export function homeGeom(t, plot) {
  let m = homeGeoms.get(t);
  if (!m) {
    const k = partMasks(t, HOME_LONG); let x0 = k.w; let y0 = k.h; let x1 = -1; let y1 = -1;
    for (let j = 0; j < k.owner.length; j += 1) if (k.owner[j]) { const x = j % k.w; const y = (j - x) / k.w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const top = new Int16Array(k.w).fill(k.h);   // each column's topmost pixel of the picture
    for (let j = 0; j < k.owner.length; j += 1) if (k.owner[j]) { const x = j % k.w; top[x] = Math.min(top[x], (j - x) / k.w); }
    m = { box: [x0, y0, x1, y1], door: k.door, perch: k.perch, top }; homeGeoms.set(t, m);
  }
  const dx = plot.x - Math.round((m.box[0] + m.box[2]) / 2); const dy = plot.y - m.box[3];
  return { box: [m.box[0] + dx, m.box[1] + dy, m.box[2] + dx, m.box[3] + dy], top: (x) => (x - dx >= 0 && x - dx < m.top.length && m.top[x - dx] < m.box[3] + 1 ? m.top[x - dx] + dy : Infinity), door: m.door && [Math.round(m.door[0] + dx), Math.round(m.door[1] + dy), m.door[2]], perch: m.perch && [Math.round(m.perch[0] + dx), Math.round(m.perch[1] + dy)] };
}

/** How much of box b a home's picture covers: its pixels from each column's top down to the box's bottom row. */
const under = (hm, b) => { let n = 0; for (let x = Math.ceil(b[0]); x < b[2]; x += 1) n += Math.max(0, Math.min(b[3], hm.box[3]) - Math.max(b[1], hm.top(x))); return n; };
const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/**
 * The preserve's cast for a kid: { animals, homes }. pages: the pages there are (PAGES); here(id):
 * does this device hold the kid's picture of that page; H: the panel's geometry (HOLLOW).
 * homes: [{ id, x, y, look, box, door, perch }] for each plot whose page is on the kid's rack or has
 * an animal living here: look 'color' (alive here) or 'ghost'; x, y the plot (the home's bottom
 * middle); box, door and perch from homeGeom.
 * animals: [{ id, moves, size, w, h, spot, lane, x, y, row, floor, room, travels, perch, bed }], in
 * page order: w x h its box at its Oak Hollow size (craftrules.js hollowLong); x and y where its feet
 * stand (panel pixels), row the feet row it is drawn by among homes and animals (a bird on a home's
 * branch is drawn after that home), floor the ground row under it (a gift lands there), room
 * [left, right] how far it may go from x, travels whether it moves along the ground.
 * spot: the home it stands by (walkers, and hoppers: the pond's hopper on its mud bank), 'perch' or
 * 'front' (an unknown way of moving, or a home not in the panel); lane: how many stood at that spot
 * before it. perch (a percher's): 'stump' (a bigger bird: the mossy stump, the next beside it on the
 * ground), 'home' (a small one: its home's perch, on the colored home or on its ghost) or 'sign' (the
 * top of its home plot's sign post, for a home with no perch). bed, where it sleeps at bedtime: 'door' (in its colored home's
 * doorway: the widest of the home's sleepers no wider than DOOR_FIT doorways, else the narrowest),
 * 'spot' (where it stands, beside its home), 'perch' or null (awake: NIGHT_AWAKE).
 * Walkers and hoppers with a PLACES entry stand there unless they would stand in front of the sign
 * of a home not colored yet; each other takes the place by its home that hides least: never in
 * front of such a sign when there is room elsewhere, never hiding half of an animal placed before
 * it nor standing half hidden behind them, then the least of the doorways, the homes, the
 * decoration spots and the other animals, nearest its home; never with its feet in the pond's
 * water, and roaming never into it.
 */
export function castOf(kid, pages = PAGES, here = () => true, H = HOLLOW) {
  const oak = pages.filter((p) => p.zone === 'oak');
  const living = (p) => isAlive(kid, p.id) && Boolean(here(p.id));
  const [g0, g1] = H.ground; const [w0, w1] = H.walk;
  const alive = oak.filter((p) => p.kind === 'animal' && living(p));
  // the homes: a page on the kid's rack, or one an animal living here lives in
  const rack = new Set(rackPages(kid, pages).map((p) => p.id));
  const homes = [];
  for (const h of H.homes) {
    const page = oak.find((p) => p.id === h.id && p.kind === 'home');
    if (!page || !(rack.has(page.id) || living(page) || alive.some((a) => a.home === page.id))) continue;
    homes.push({ id: h.id, x: h.x, y: h.y, look: living(page) ? 'color' : 'ghost', ...homeGeom(page, h) });
  }
  const homeOf = (p) => homes.find((h) => h.id === p.home) || null;
  const plotOf = (p) => H.homes.find((h) => h.id === p.home) || null;
  const water = { x0: H.pond.x0 - 12, x1: H.pond.x1 + 16, y1: H.pond.y - 1 };
  const wet = (x, y, w) => y >= g0 && y <= water.y1 && x + w / 3 > water.x0 && x - w / 3 < water.x1;
  // the signs of homes not colored yet (a colored home's sign has done its job), with their foot row: one standing behind a sign is drawn behind it
  const signs = Object.entries(H.signs).filter(([id]) => !homes.some((h) => h.id === id && h.look === 'color')).map(([, s]) => [s.x - 8, s.y - 20, s.x + 8, s.y + 1, s.y]);
  const hidesSign = (B, y) => signs.some((s) => y >= s[4] && overlap(B, s) > 0);
  const decor = SPOTS.filter((s) => s.on === 'ground');
  const stumpFoot = H.perch.y + 23; const stump = [H.perch.x - 22, H.perch.y, H.perch.x + 24, stumpFoot];
  const placed = [];   // boxes taken: [x0, y0, x1, y1, feet row]
  const out = new Map(); const taken = {};
  const lane = (spot) => (taken[spot] = (taken[spot] ?? -1) + 1);
  const put = (p, o) => { const [w, h] = boxOf(p); const a = { id: p.id, moves: o.moves, size: p.size, w, h, lane: lane(o.spot), row: o.y, floor: o.y, ...o }; out.set(p.id, a); placed.push([a.x - w / 2, a.y - h, a.x + w / 2, a.y, a.row, SIZES.indexOf(p.size), a.moves === 'perch']); };
  const moveOf = (p) => (p.moves === 'hop' || p.moves === 'perch' ? p.moves : 'walk');
  // a PLACES place, unless it would hide the sign of a home not colored yet
  const placeOf = (p) => {
    const set = PLACES[p.id]; const plot = plotOf(p); if (!set || !plot || moveOf(p) === 'perch') return null;
    const [w, h] = boxOf(p); const x = clamp(plot.x + set[0], w0, w1); const y = clamp(plot.y + set[1], g0, g1);
    return hidesSign([x - w / 2, y - h, x + w / 2, y], y) ? null : { x, y, room: [Math.min(0, Math.max(w0, x + set[2]) - x), Math.max(0, Math.min(w1, x + set[3]) - x)] };
  };
  const rank = (p) => (moveOf(p) === 'perch' ? 0 : placeOf(p) ? 1 : 2);   // the perched and the placed first: the rest find room round them
  const order = [...alive].sort((u, v) => rank(u) - rank(v) || SIZES.indexOf(u.size) - SIZES.indexOf(v.size));
  for (const p of order) {
    const moves = moveOf(p); const [w, h] = boxOf(p); const plot = plotOf(p); const home = homeOf(p);
    if (moves === 'perch') {
      const small = p.size === 's' && plot;
      if (small && home?.perch) { const [x, y] = home.perch; put(p, { moves, spot: 'perch', perch: 'home', x, y, row: home.y + 0.5, floor: clamp(home.y + 6, g0, g1), room: [0, 0], travels: false, perchW: 10 }); continue; }
      if (small && H.signs[plot.id]) { const s = H.signs[plot.id]; put(p, { moves, spot: 'perch', perch: 'sign', x: s.x, y: s.y - 20, row: Math.max(s.y, home?.y ?? 0) + 0.5, floor: clamp(s.y + 4, g0, g1), room: [0, 0], travels: false, perchW: 14 }); continue; }
      const n = taken.perch ?? -1;
      if (n < 0) { put(p, { moves, spot: 'perch', perch: 'stump', x: H.perch.x + STUMP_DX, y: H.perch.y, row: g1 + 1, floor: clamp(H.perch.y + 34, g0, g1), room: [0, 0], travels: false, perchW: H.perch.w }); continue; }
      const x = clamp(H.perch.x + STUMP_DX + ((n + 1) % 2 ? 1 : -1) * 34 * Math.ceil((n + 1) / 2), w0, w1);   // the stump holds one: the next stand beside it
      put(p, { moves, spot: 'perch', perch: 'stump', x, y: g0 + 8, room: [0, 0], travels: false });
      continue;
    }
    const pond = moves === 'hop' && p.home === 'oak-pond' && plot;   // the pond's hopper keeps its mud bank
    const spot = plot ? plot.id : 'front';
    const set = placeOf(p);
    if (set) { put(p, { moves, spot, ...set, travels: true }); continue; }
    const cx = plot ? plot.x : Math.round((w0 + w1) / 2);
    const sz = p.size in ROWS ? p.size : 'm';
    const rowAt = (x, dy = ROWS[sz]) => { if (pond) return clamp(H.pond.feet ?? H.pond.y, g0, g1); const y = clamp((plot ? plot.y : g1 - 2) + dy, g0, g1); return wet(x, y, w) ? clamp(water.y1 + 1 + POND_ROW[sz], g0, g1) : y; };
    let best = null;
    const [lo0, hi0] = pond ? [H.pond.x0 + w / 3, H.pond.x1 - w / 3] : [Math.max(w0, w / 2, cx - FAR), Math.min(w1, H.W - w / 2, cx + FAR)];
    for (let x = Math.ceil(lo0); x <= hi0; x += 2) for (const y of new Set([rowAt(x), rowAt(x, FRONT_ROW)])) {
      if (wet(x, y, w)) continue;
      const B = [x - w / 2, y - h, x + w / 2, y];
      if (placed.some((q) => y > q[4] && overlap(B, q) > ((q[2] - q[0]) * (q[3] - q[1])) / 2)) continue;   // never hides half of another,
      if (placed.reduce((n, q) => n + (q[4] > y ? overlap(B, q) : 0), 0) > (w * h) / 2) continue;      // nor stands half hidden behind the others
      let c = (x - cx) ** 2 * W8.far;   // far from home costs more the farther
      if (hidesSign(B, y)) c += W8.sign * 1e4;   // never in front of a sign still to grow by, unless there is nowhere else
      for (const hm of homes) {
        if (y >= hm.y) { c += under(hm, B) * W8.home; if (hm.door && hm.look === 'color') c += overlap(B, [hm.door[0] - hm.door[2] / 2, hm.door[1] - 24, hm.door[0] + hm.door[2] / 2, hm.door[1]]) * (hm.id === p.home ? W8.own : W8.door); } else c += under(hm, B) * W8.behind;
      }
      if (y < stumpFoot) c += overlap(B, stump) * W8.stump;   // the painted stump stands in front of it
      for (const d of decor) if (y >= d.y - 1) c += overlap(B, [d.x - 10, d.y - 18, d.x + 10, d.y]) * W8.decor;
      for (const q of placed) { const o = overlap(B, q); if (o) c += o * (y <= q[4] ? W8.back : SIZES.indexOf(p.size) <= q[5] ? (q[6] ? W8.perched : W8.big) : W8.small); }   // behind another, or in front of it: one as big or bigger in front hides it
      if (!best || c < best.c) best = { x, y, c };
    }
    if (!best) best = { x: cx, y: rowAt(cx) };
    const { x, y } = best;
    const reach = pond ? Infinity : moves === 'hop' ? ROAM.hop : p.size === 'l' ? ROAM.l : ROAM.walk;
    let lo = pond ? H.pond.x0 : Math.max(w0, x - reach); let hi = pond ? H.pond.x1 : Math.min(w1, x + reach);
    if (y <= water.y1) hi = Math.min(hi, Math.floor(water.x0 - w / 3));   // its feet keep out of the water
    put(p, { moves, spot, x, y, room: [Math.min(0, lo - x), Math.max(0, hi - x)], travels: true });
  }
  // where each sleeps: perchers on their perch, the owl awake; of a colored home's sleepers the one that fits its doorway best is in it
  for (const a of out.values()) a.bed = NIGHT_AWAKE.includes(a.id) ? null : a.moves === 'perch' ? 'perch' : 'spot';
  for (const hm of homes) {
    if (hm.look !== 'color' || !hm.door) continue;
    const most = DOOR_FIT * hm.door[2];   // the widest that curls up in it, else the narrowest
    const mine = [...out.values()].filter((a) => a.bed === 'spot' && pages.find((p) => p.id === a.id)?.home === hm.id);
    if (!mine.length) continue;
    const fits = mine.filter((a) => a.w <= most);
    (fits.length ? fits.reduce((b, a) => (a.w > b.w ? a : b)) : mine.reduce((b, a) => (a.w < b.w ? a : b))).bed = 'door';
  }
  return { animals: alive.map((p) => out.get(p.id)), homes: homes.map(({ id, x, y, look, box, door, perch }) => ({ id, x, y, look, box, door, perch })) };
}

const denverHour = (date) => {
  try { return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', hour: 'numeric', hourCycle: 'h23' }).format(date)); } catch { return date.getHours(); }
};

/** Bedtime in the preserve: from 8 PM in Denver until sunrise. */
export function bedtime(date = new Date()) {
  const h = denverHour(date);
  return h >= 20 || (h < 12 && isNightAt(date));
}

/** Is the animal of this page asleep at this moment? At bedtime, all but the night's own (NIGHT_AWAKE: an owl is awake at night). */
export const sleeps = (id, date = new Date()) => !NIGHT_AWAKE.includes(id) && bedtime(date);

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
    try { const look = lookFor(row.doc, t); set = { look, live: livePuppet(look, t, hollowLong(t)), extras: extrasOf(row.doc), t }; } catch { set = null; }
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
      art = { cv: f.back && frameCanvas(f.back), front: f.front && frameCanvas(f.front), box: opaqueBox(layers), door: f.door, open: doorOpening(t, HOME_LONG), solid: solidOf(layers) };
    } else art = ghostOf(pageFor(h.id));
  } catch { art = null; }
  homeArt.set(key, art);
  return art;
}

/** Which pixels of a home's picture are opaque: { w, h, on } (1 a pixel), from its layers. */
function solidOf(layers) {
  const { w, h } = layers[0]; const on = new Uint8Array(w * h);
  for (const f of layers) for (let j = 0; j < on.length; j += 1) if (f.data[4 * j + 3]) on[j] = 1;
  return { w, h, on };
}

/** The page's shape at HOME_LONG (preservehome.js ghostShape: thin parts close together are one mass): a pale paper-white fill, its outline in dashes of paper white, each with a dark pixel under it so it reads on light and dark ground. */
function ghostOf(t) {
  const { w, h, on } = ghostShape(t, HOME_LONG);
  const data = new Uint8ClampedArray(w * h * 4); const [r, g, b] = [1, 3, 5].map((i) => parseInt(PAPER.slice(i, i + 2), 16));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && on[y * w + x] > 0;
  const dash = (x, y) => inside(x, y) && !((x + y) & 2) && !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = 4 * (y * w + x);
      if (dash(x, y)) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 235; } else if (dash(x - 1, y - 1) || dash(x, y - 1)) { data[i] = 42; data[i + 1] = 32; data[i + 2] = 51; data[i + 3] = 120; } else if (inside(x, y)) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 77; }
    }
  }
  const f = { w, h, data }; const box = opaqueBox([{ w, h, data: data.map((v, i) => (i % 4 === 3 ? (on[i >> 2] ? 255 : 0) : v)) }]);
  return { cv: frameCanvas(f), front: null, box, door: doorFrame(t, HOME_LONG, true), open: null, solid: { w, h, on } };
}

// ---------- the screen ----------

// on: mounted; cv the panel, bg its painting, front what stands over the animals; animals:
// [{ id, moves, spot, lane, x, y, room, travels, live, brain, out, tile, box, foot, asleep, poke }];
// view { key, x, wide, auto, kept, at }: the opening the stage's scroll belongs to, the close view's
// left edge in panel pixels, whether everyone shows (the whole panel, looking only), whether it still
// stands where the start rule put it (kept: where the kid left it before this opening; at: the
// scroll the code last set); k: CSS px a panel pixel up
// close; row the heart row's canvas, pinned to the view over the stage (rowSig: what it shows);
// points { wish, gift } the edge pointers ({ el, x, sig }); all the "see everyone" button; glide
// { from, to, at } the view gliding (left edges); follow the animal the view follows as it dashes
// (hide and seek); down a pointer pressed on the panel ({ x, y, far, rub, pan }), rubbed when the
// last rub or drag ended (its click is not a tap);
// card: the page whose portrait is open; pending: a tapped animal whose card opens once it reacts;
// visitor: today's (visitorOf), vt its clock in seconds, vpos where the butterfly is drawn, gone
// { at, from } when it was shooed; hint: the hint line, said a passing line it shows until saidUntil;
// wild: today's wild visitor (preservelife.js visitorToday) as an animal of its own, paper white.
// An animal (and the wild visitor) may also have: place [x, y] where its feet are while the screen
// moves it (in place of its own spot and the brain's steps), face (1 or -1) the way it faces then,
// trip a move under way (goTo), hideAt the hiding place it is behind (drawn through hideFrame) and
// peek the box of what shows of it, inHome the home it is drawn inside of (between the home's back
// and front), inDoor (in the doorway: only what shows through the home's opening is drawn), bubble a
// home's outline it dreams of, home its home (homeLifeOf), later a timer, hit its drawn pixels (a tap
// finds it by them). drawn: the animals in the order last drawn; bed: bedtime now (no dreams drawn).
const S = { on: false, kidId: null, salt: 0, view: null, el: null, cv: null, bg: null, front: null, homes: [], animals: [], drawn: [], night: false, bed: false, raf: 0, last: 0, checked: 0, dirty: true, card: null, pending: null, player: null, visitor: null, vt: 0, vq: -1, vpos: null, gone: null, hint: null, said: '', saidUntil: 0, bubbleT: 0, seen: { n: -1, ids: new Set() }, wild: null, k: 0, row: null, rowSig: '', points: null, all: null, glide: null, follow: null, down: null, rubbed: 0 };
const win = globalThis.window;

/** For tests: what the preserve shows (boxes in panel pixels). */
export function preserveState() {
  const one = (a) => ({ id: a.id, x: a.x, y: a.y, act: a.out?.act || null, asleep: a.asleep, box: a.box, place: a.place ? [...a.place] : null, inHome: a.inHome || null, hidden: a.hideAt?.id || null, peek: a.peek || a.peekLast || null, bubble: Boolean(a.bubble), home: a.home ? { id: a.home.id, color: a.home.color, door: a.home.door || null, at: a.home.at, bedAt: a.home.bedAt || null, visit: a.home.visit, bed: a.home.bed } : null, inDoor: Boolean(a.inDoor) });
  const side = (p) => (p?.sig ? Number(p.sig.split('|')[0]) : 0);
  const view = S.view && S.k ? { x: S.view.x, span: spanOf(), wide: Boolean(S.view.wide), gliding: Boolean(S.glide), following: Boolean(S.follow), points: { wish: side(S.points?.wish), gift: side(S.points?.gift) } } : null;
  return { on: S.on, visit: visit.id, status: visit.status, night: S.night, card: S.card, butterfly: S.vpos, animals: S.animals.map(one), wild: S.wild ? { ...one(S.wild), met: !S.wild.hideAt } : null, life: lifeState(), view };
}

/** The kid whose Oak Hollow shows: the one visited, or the kid's own. */
const shownKid = () => (visit.id ? hostOf(visit.id) : kidById(ui.kidId));
const kidOf = (id) => kidById(id) || hostOf(id);
const FADE = 700;   // ms an animal arriving on a visit takes to fade in

const hintNow = (animals, homes, now, night, away = false) => hintOf({ animals: animals.length, perch: animals.filter((a) => NIGHT_AWAKE.includes(a.id)).length, den: homes.some((h) => h.id === 'oak-den' && h.look === 'color'), bed: bedtime(now), night, visit: away });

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
      <div class="pv-wrap"><div id="craft-preserve" class="pv-stage" data-cast="${esc(sign)}" data-visit="${esc(away ? `${kid.id}:${visit.status}` : '')}"></div><button class="pv-all" type="button" aria-label="See everyone in Oak Hollow">Everyone</button></div>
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
  Object.assign(S, { on: false, el: null, cv: null, animals: [], drawn: [], homes: [], pending: null, hint: null, said: '', wild: null, row: null, points: null, all: null, glide: null, follow: null, down: null });
}

/** An animal's own box, [w, h] panel pixels: the picture it is cut to (preserveplay.js hides it by this). */
const bodyBox = (L) => [L.w - 2 * L.pad, L.h - 2 * L.pad];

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
  Object.assign(S, { on: true, kidId: kid.id, el, dirty: true, pending: null, visitor: visitorOf(kid.id, today()), gone: null, vpos: null, bed: bedtime() });
  const cast = castOf(kid, PAGES, (id) => Boolean(heldArt(kid.id, id)));
  S.homes = cast.homes.map((h) => ({ ...h, art: homeOf(kid, h) })).filter((h) => h.art);
  const now = new Date(); const t0 = performance.now();
  if (S.seen.n !== (visit.id ? visit.n : -1)) S.seen = { n: visit.id ? visit.n : -1, ids: new Set() };
  S.animals = [];
  for (const a of cast.animals) {
    const set = puppetOf(kid, a.id); if (!set) continue;
    const half = Math.ceil((set.live.geom.w * set.live.k) / 2) + 1;   // its whole body stays in the panel
    a.room = [Math.min(0, Math.max(a.room[0], half - a.x)), Math.max(0, Math.min(a.room[1], HOLLOW.W - half - a.x))];
    S.animals.push({ ...a, t: set.t, set, live: set.live, brain: new LiveBrain(set.live, brainSeed(kid.id, a.id, S.salt)), out: null, tile: canvasOf(1, 1), box: null, foot: footOf(drawLive(set.live)), asleep: sleeps(a.id, now), poke: false, born: visit.id && !S.seen.ids.has(a.id) ? t0 : 0 });
    if (visit.id) S.seen.ids.add(a.id);
  }
  const box = document.createElement('div'); box.className = 'pv-box';
  S.cv = canvasOf(HOLLOW.W, HOLLOW.H); S.cv.className = 'pv-canvas';
  S.cv.setAttribute('aria-label', `Oak Hollow: ${S.animals.length ? S.animals.map((a) => pageFor(a.id).name).join(', ') : 'nobody lives here yet'}`);
  box.append(S.cv); el.replaceChildren(box);
  const wrap = el.parentElement;
  wrap.querySelectorAll('.pv-row, .pv-point').forEach((n) => n.remove());
  S.row = canvasOf(ROW_W, ROW_H); S.row.className = 'pv-row'; S.rowSig = '';
  S.points = { wish: pointOf('wish'), gift: pointOf('gift') };
  wrap.append(S.row, S.points.wish.el, S.points.gift.el);
  S.all = wrap.querySelector('.pv-all');
  if (S.all) S.all.onclick = (e) => { e.stopPropagation(); sounds.tap(); seeAll(!S.view?.wide); };
  S.glide = null; S.follow = null; S.down = null;
  const key = `${kid.id}|${visit.id ? visit.n : ''}|${S.salt}`;   // the opening the view belongs to
  if (S.view?.key !== key) S.view = { key, wide: false, x: null, auto: true, kept: kept.get(keptKey(kid.id)) };
  paintBack();
  layout();
  el.addEventListener('scroll', onScroll, { passive: true });
  el.addEventListener('wheel', () => { S.glide = null; S.follow = null; }, { passive: true });
  S.cv.addEventListener('click', onTap);
  S.cv.addEventListener('pointerdown', onDown);
  S.cv.addEventListener('pointermove', onRub);
  S.cv.addEventListener('pointerup', onUp);
  S.cv.addEventListener('pointercancel', onUp);
  for (const a of S.animals) a.home = homeLifeOf(kid, a);
  fillStrip(kid);
  lifeStart(kid);
  wildStart(kid);
  // a new opening: on the wish, else where the kid left it, else the newest animal, else the den, again as pictures
  // arrive (each drawn again) until the view is moved; drawn again after that: where it was
  if (S.view.auto && !S.view.wide) {
    const den = (HOLLOW.homes.find((h) => h.id === 'oak-den') || HOLLOW.homes[0]).x;
    S.view.x = viewStart({ wish: life.wish ? life.wish.a.x : null, kept: S.view.kept, newest: newestOf(kid, S.animals)?.x, den, span: spanOf(), W: HOLLOW.W });
  }
  if (!S.view.wide) scrollView(S.view.x);
  edges();
  if (keepCard && S.animals.some((a) => a.id === keepCard)) openCard(keepCard);
  start();
}

/** The painted panel for now (day or night), without the sign posts of homes that have grown (a colored home takes its sign's place). */
function paintBack() {
  S.night = shownNight();
  S.bg = canvasOf(HOLLOW.W, HOLLOW.H);
  S.front = paintHollow(S.bg, { night: S.night })?.front || null;
  const { bare } = hollowPixels(S.night); const g = S.bg.getContext('2d');
  for (const h of S.homes) if (h.look === 'color' && bare[h.id]) { const b = bare[h.id]; g.putImageData(new ImageData(b.data, b.w, b.h), b.x, b.y); }
  S.dirty = true;
}

/**
 * The canvas grown to whole device pixels: up close on a tablet as big as shows about HOLLOW.view
 * panel pixels across, from 2 up to 3 CSS px a panel pixel; 2 on a phone (S.k). The stage scrolls
 * over the rest. Seeing everyone: the whole panel at about half that, in whole device pixels where
 * it fits (on a narrow phone, as wide as the screen). The heart row's canvas sits over the stage's
 * top left corner at the close size.
 */
function layout() {
  if (!S.cv) return;
  const dpr = win.devicePixelRatio || 1; const box = S.cv.parentElement;
  const least = Math.max(1, Math.round(2 * dpr)); const most = win.innerWidth <= 700 ? least : Math.max(least, Math.round(3 * dpr));
  const room = (S.el?.closest('.screen')?.clientWidth || win.innerWidth) - 6;   // the screen's width, inside the stage's border
  const q = Math.max(least, Math.min(most, Math.floor((room * dpr) / HOLLOW.view)));
  S.k = q / dpr;
  const wide = Boolean(S.view?.wide); let k = S.k;
  if (wide) {   // inside the screen's padding, so the whole panel shows with nothing to scroll
    const scr = S.el?.closest('.screen'); const cs = scr && win.getComputedStyle(scr);
    const inside = (scr ? scr.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) : win.innerWidth) - 6;
    const fit = Math.floor((inside * dpr) / HOLLOW.W); k = fit >= 1 ? Math.min(fit, Math.max(1, Math.floor(q / 2))) / dpr : Math.floor(inside) / HOLLOW.W;
  }
  box.style.width = `${Math.ceil(HOLLOW.W * k)}px`; box.style.height = `${Math.ceil(HOLLOW.H * k)}px`;
  Object.assign(S.cv.style, { width: `${HOLLOW.W}px`, height: `${HOLLOW.H}px`, transform: `scale(${k})` });
  S.el?.parentElement?.classList.toggle('wide', wide);
  allButton(wide);
  if (S.row) {
    S.row.hidden = wide;
    Object.assign(S.row.style, { width: `${ROW_W}px`, height: `${ROW_H}px`, transform: `scale(${S.k})`, left: `${3 + (ROW[0] - ROW_PAD) * S.k}px`, top: `${3 + (ROW[1] - ROW_PAD) * S.k}px` });
  }
  if (S.points) for (const p of Object.values(S.points)) p.sig = 'again';   // placed afresh on the next frame
}
/** How many panel pixels the close view shows across. */
const spanOf = () => (S.el && S.k ? S.el.clientWidth / S.k : HOLLOW.view);
/** Where the kid left the view this session, by the Oak Hollow shown (their own, or a sibling's on a visit): its left edge. */
const kept = new Map();
const keptKey = (id = S.kidId) => `${visit.id ? 'visit' : 'own'}|${id}`;
/** The close view's left edge to x (panel pixels): the stage scrolled there (as far as it goes). */
function scrollView(x) {
  if (!S.el || !S.k || !S.view || S.view.wide) return;
  S.el.scrollLeft = Math.max(0, x * S.k);
  S.view.at = S.el.scrollLeft; S.view.x = S.view.at / S.k; kept.set(keptKey(), S.view.x);
  S.dirty = true;
}
/**
 * The stage scrolled (a finger, the mouse, a glide): where the view's left edge is (panel pixels) is
 * kept, the edge fades follow and the panel is drawn again (what is pinned to the view moves). A
 * scroll the code did not ask for (scrollView) is the kid's: the opening's start rule is done.
 */
function onScroll() {
  if (S.view && S.k && !S.view.wide) {
    if (Math.abs(S.el.scrollLeft - (S.view.at ?? -9)) > 1) S.view.auto = false;
    S.view.x = S.el.scrollLeft / S.k; kept.set(keptKey(), S.view.x); S.dirty = true;
  }
  edges();
}
/** A soft fade on each edge of the stage that has more scene past it. */
function edges() {
  const el = S.el; const wrap = el?.parentElement; if (!wrap) return;
  wrap.classList.toggle('fade-l', el.scrollLeft > 2);
  wrap.classList.toggle('fade-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
}
win?.addEventListener('resize', () => { if (!S.on) return; const x = S.view?.x; layout(); if (x != null) scrollView(x); edges(); });

/** The view glides (about 300 ms) to put x (panel pixels) in its middle. */
function glideTo(x) {
  if (!S.el || !S.view || S.view.wide) return;
  const from = S.el.scrollLeft / S.k; const to = leftFor(x, spanOf(), HOLLOW.W);
  S.view.auto = false;
  S.glide = Math.abs(to - from) < 1 ? null : { from, to, at: performance.now() };
}
/** Each frame: a glide under way, else the view following a dashing animal (hide and seek) while no finger is on the panel. */
function viewStep(now) {
  const g = S.glide;
  if (g) { scrollView(glideAt(g.from, g.to, now - g.at)); if (now - g.at >= GLIDE_MS) S.glide = null; return; }
  const a = S.follow; if (!a) return;
  if (life.hide?.a !== a || S.view?.wide) { S.follow = null; return; }
  if (!a.trip || S.down) return;
  const x = where(a)[0]; const to = follow(S.view.x, x, spanOf(), HOLLOW.W);
  if (Math.abs(to - S.view.x) > 40) glideTo(x); else if (Math.abs(to - S.view.x) >= 0.5) scrollView(to);   // far out of view: a glide, not a jump
}

/**
 * Everyone at once (on) or back up close (off: with the view's middle at x when a tap on the
 * panel brought it back, else where it was). Seeing everyone is for looking: no wish bubble, no
 * find, no hiding wild visitor; it waits while a game is on.
 */
function seeAll(on, x = null) {
  if (!S.view || !S.el || Boolean(S.view.wide) === on) return;
  if (on && gameOn()) return;
  S.glide = null; S.follow = null;
  S.view.wide = on; S.view.auto = false;
  layout();
  if (on) { S.el.scrollLeft = 0; say('Here is everyone! Tap a place to go there.', 6000); } else { S.said = ''; scrollView(x == null ? S.view.x : leftFor(x, spanOf(), HOLLOW.W)); showHint(new Date()); }
  edges(); S.dirty = true;
}
/** The "Everyone" button, or while everyone shows the same button as "Back" (up close again). */
function allButton(wide) {
  const b = S.all; if (!b || b.dataset.wide === String(wide)) return;
  b.dataset.wide = String(wide);
  b.replaceChildren(spriteCanvas(13, 9, wide ? paintBackIcon : paintAllIcon, 2), wide ? 'Back' : 'Everyone');
  b.setAttribute('aria-label', wide ? 'Back up close' : 'See everyone in Oak Hollow');
}
/** A game is under way: hide and seek, a trick, a snack in the air, a pat, or a decoration being placed. */
const gameOn = () => Boolean(life.hide || life.trick || life.toss || life.rubbing || life.placing);
/** The "see everyone" button's icon: a little wide picture of the Hollow with three animals in it. */
function paintAllIcon(put) {
  const ink = '#4a3d5c';
  for (let y = 0; y < 9; y += 1) for (let x = 0; x < 13; x += 1) put(x, y, x === 0 || y === 0 || x === 12 || y === 8 ? ink : y < 5 ? '#bfe3f2' : '#7fb35c');
  for (const [x, y, c] of [[3, 5, '#e07b28'], [6, 4, '#8a5a2b'], [9, 5, '#f1f3f5']]) { put(x, y, c); put(x + 1, y, c); put(x, y + 1, c); put(x + 1, y + 1, c); }
}

/** The "Back" button's icon: an arrow pointing left, in the button's ink. */
function paintBackIcon(put) {
  const ink = '#4a3d5c';
  for (const [x, y] of [[4, 1], [3, 2], [2, 3], [1, 4], [2, 5], [3, 6], [4, 7]]) { put(x, y, ink); put(x + 1, y, ink); }
  for (let x = 3; x <= 11; x += 1) { put(x, 4, ink); if (x > 4) { put(x, 3, ink); put(x, 5, ink); } }
}

// ---------- the edge pointers: a wish or a gift past the view's edge ----------

const POINT_IN = 8;   // a thing this many panel pixels inside the view's edge, or less, is pointed to
/** An edge pointer's button (hidden until wanted): a tap glides the view to what it points to. */
function pointOf(key) {
  const el = document.createElement('button'); el.type = 'button'; el.className = 'pv-point'; el.dataset.point = key; el.hidden = true;
  const p = { el, x: null, sig: '' };
  el.addEventListener('click', (e) => { e.stopPropagation(); if (p.x == null) return; sounds.tap(); glideTo(p.x); });
  return p;
}
/** An edge pointer's picture: an arrow out to its side and the wish's icon (or the gift's bundle). */
function pointArt(kind, side) {
  const gift = kind === 'gift'; const iw = gift ? 13 : 9; const ih = gift ? 12 : 9; const w = iw + 5; const my = ih >> 1;
  return spriteCanvas(w, ih, (put) => {
    const arrow = ['..o', '.oo', 'ooo', '.oo', '..o'];
    arrow.forEach((r, j) => { for (let i = 0; i < 3; i += 1) if (r[i] === 'o') put(side < 0 ? i : w - 1 - i, my - 2 + j, '#4a3d5c'); });
    const ox = side < 0 ? 5 : 0;
    if (gift) paintGift((x, y, c) => put(ox + x, y, c), [6, 11]); else paintWishIcon((x, y, c) => put(ox + x, y, c), kind, [0, 0]);
  }, pointPx());
}
/** CSS px a pixel of an edge pointer's picture. */
const pointPx = () => (S.k >= 2.5 ? 3 : 2);
/** Each frame: a pointer at the view's left or right edge for the open wish's bubble and for a waiting gift when they are out of view (none while everyone shows). */
function pointsStep() {
  if (!S.points || !S.view) return;
  const wide = Boolean(S.view.wide); const span = spanOf(); const left = S.view.x || 0; const w = life.wish; const b = life.bubble;
  const at = {
    wish: !wide && life.own && w && b ? { kind: w.k, x: b[0] + b[2] / 2, y: b[1] + 7, dim: !life.open, label: `The ${nameOf(w.p)}'s wish: go there` } : null,
    gift: !wide && life.own && life.gift ? { kind: 'gift', x: life.gift.x, y: life.gift.y - 6, dim: !life.open, label: 'A gift is waiting: go there' } : null,
  };
  const top0 = 3 + (ROW[1] + HEART.h + 4) * S.k; const allBottom = S.all ? S.all.offsetTop + S.all.offsetHeight + 6 : top0;
  for (const key of ['wish', 'gift']) {
    const p = S.points[key]; const t = at[key]; const side = t ? sideOf(t.x, left, span, POINT_IN) : 0;
    p.x = side ? t.x : null;
    const ph = (t?.kind === 'gift' ? 12 : 9) * pointPx() + 14;   // its height: the picture, padding and border
    const top = side ? Math.round(clamp(3 + t.y * S.k - ph / 2, side < 0 ? top0 : allBottom, 3 + HOLLOW.H * S.k - ph - 4)) : 0;
    const sig = side ? `${side}|${t.kind}|${t.dim}|${top}` : '';
    if (sig === p.sig) continue;
    const was = p.sig.split('|'); p.sig = sig; p.el.hidden = !side; if (!side) continue;
    if (was[0] !== String(side) || was[1] !== t.kind) p.el.replaceChildren(pointArt(t.kind, side));
    p.el.className = `pv-point ${side < 0 ? 'l' : 'r'}${t.dim ? ' dim' : ''}`;
    p.el.style.top = `${top}px`; p.el.setAttribute('aria-label', t.label);
  }
  if (S.all) S.all.disabled = gameOn();
}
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
    for (const a of S.animals) a.asleep = sleeps(a.id, now);
    S.bed = bedtime(now);
    showHint(now);
  }
  if (S.wild && S.wild.asleep !== sleeps(S.wild.id) && S.checked === t) S.wild.asleep = sleeps(S.wild.id);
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
  viewStep(now);
  if (S.dirty) draw();
  paintRow(now);
  pointsStep();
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
  const wide = Boolean(S.view?.wide);   // everyone at once: no find, no hiding wild visitor (looking for those up close is the game)
  const things = [...life.decor.filter((d) => d.on !== 'tree').map((d) => ({ y: d.y, z: 0, d })), ...(life.find && !wide ? [{ y: life.find.y, z: 2, find: life.find }] : []), ...(life.gift ? [{ y: life.gift.y, z: 2, gift: life.gift }] : [])];
  const signs = Object.keys(HOLLOW.signs).filter((id) => !S.homes.some((h) => h.id === id && h.look === 'color')).map((id) => ({ y: HOLLOW.signs[id].y, z: 0.5, sign: id }));   // in front of whoever stands behind it
  const scenery = OCCLUDERS.map((id) => ({ y: occluder(id, S.night).foot, z: 0.5, scenery: id }));   // the stump, the bank, the old oak, the thicket: over whoever stands behind them
  const rowOf = (a) => (a.hideAt ? hideRow(a.hideAt) : a.place ? where(a)[1] : a.row ?? a.y);
  const items = [...S.homes.map((h) => ({ y: h.y, z: 0, h })), ...signs, ...scenery, ...everyone().filter((a) => !a.inHome && !(wide && a.wild && a.hideAt)).map((a) => ({ y: rowOf(a), z: 1, a })), ...things].sort((u, v) => u.y - v.y || u.z - v.z);
  S.drawn = [];
  for (const it of items) {
    if (it.d) { decorAt(cx, put, it.d); continue; }
    if (it.find) { const { h } = findSize(it.find.id); paintFind(put, it.find.id, [it.find.x, Math.min(HOLLOW.H - 2, it.find.y + (h >> 1))], { night: S.night, t: S.vt }); continue; }
    if (it.gift) { paintGift(put, [it.gift.x, it.gift.y], { night: S.night, t: S.vt }); continue; }
    if (it.sign) { const g = signArt(it.sign, S.night); if (g.cv) cx.drawImage(g.cv, g.x, g.y); continue; }
    if (it.scenery) { const g = occluder(it.scenery, S.night); if (g.cv) cx.drawImage(g.cv, g.x, g.y); continue; }
    if (it.h) {
      const { x, y } = it.h; const [x0, , x1, y1] = it.h.art.box; const art = looks(it.h.art);
      const dx = x - Math.round((x0 + x1) / 2); const dy = y - y1; it.h.org = [dx, dy];
      groundShadow(put, S.night, x, y, Math.max(8, (x1 - x0 + 1) * 0.45), 2.6);
      if (art.cv) cx.drawImage(art.cv, dx, dy);
      for (const a of everyone()) if (a.inHome === it.h.id) drawAnimal(cx, put, a, a.inDoor && it.h.art.open ? { ...it.h.art.open, dx, dy } : null);   // in its doorway: between the home's back and front, only what shows through its opening once it is in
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

/** The scenery drawn again over an animal standing behind it (by its foot row), as hollowPixels' owner names it. */
const OCCLUDERS = ['oak', 'bank', 'stump', 'thicket'];
const occluders = new Map();
/** A piece of scenery's own pixels cut from the painting (hollowPixels: what SCENERY painted last), to draw again over an animal behind it: { cv, x, y, foot (its lowest row) }. */
function occluder(id, night) {
  const key = `${id} ${night}`; if (occluders.has(key)) return occluders.get(key);
  const { back, owner } = hollowPixels(night); const who = SCENERY[id]; const W = HOLLOW.W;
  let x0 = W; let y0 = HOLLOW.H; let x1 = -1; let y1 = -1;
  for (let j = 0; j < owner.length; j += 1) if (owner[j] === who) { const x = j % W; const y = (j - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) { const g = { cv: null, x: 0, y: 0, foot: -1 }; occluders.set(key, g); return g; }
  const w = x1 - x0 + 1; const h = y1 - y0 + 1; const data = new Uint8ClampedArray(4 * w * h);
  for (let v = 0; v < h; v += 1) {
    for (let u = 0; u < w; u += 1) {
      const i = (y0 + v) * W + x0 + u; if (owner[i] !== who) continue;
      const o = 4 * (v * w + u); data[o] = back[4 * i]; data[o + 1] = back[4 * i + 1]; data[o + 2] = back[4 * i + 2]; data[o + 3] = 255;
    }
  }
  const g = { cv: frameCanvas({ w, h, data }), x: x0, y: y0, foot: y1 }; occluders.set(key, g); return g;
}

const signArts = new Map();
/** A sign post's own pixels cut from the painting (hollowPixels: what SCENERY.sign painted), to draw again over an animal behind it: { cv, x, y }. */
function signArt(id, night) {
  const key = `${id} ${night}`; if (signArts.has(key)) return signArts.get(key);
  const s = HOLLOW.signs[id]; const { back, owner } = hollowPixels(night);
  const x0 = s.x - 10; const y0 = s.y - 22; const w = 21; const h = 25; const data = new Uint8ClampedArray(4 * w * h);
  for (let v = 0; v < h; v += 1) {
    for (let u = 0; u < w; u += 1) {
      const x = x0 + u; const y = y0 + v; if (x < 0 || y < 0 || x >= HOLLOW.W || y >= HOLLOW.H) continue;
      const i = y * HOLLOW.W + x; if (owner[i] !== SCENERY.sign) continue;
      const o = 4 * (v * w + u); data[o] = back[4 * i]; data[o + 1] = back[4 * i + 1]; data[o + 2] = back[4 * i + 2]; data[o + 3] = 255;
    }
  }
  const g = { cv: frameCanvas({ w, h, data }), x: x0, y: y0 }; signArts.set(key, g); return g;
}

/**
 * The row an animal hiding at a spot is drawn by: just behind its scenery's foot, so whatever stands
 * in front of the scenery stands in front of it too; just in front of a home standing over the
 * hiding place, so the home's picture does not hide it whole.
 */
function hideRow(spot) {
  let y = hideMask(spot).foot - 0.5;
  for (const h of S.homes) if (spot.x >= h.box[0] && spot.x <= h.box[2] && spot.y >= h.box[1] && spot.y <= h.box[3]) y = Math.max(y, h.y + 0.25);
  return y;
}

/**
 * An animal on its shadow (none in a doorway or behind scenery), and where a tap finds it (a.hit:
 * its drawn pixels; a.box: its box). clip: { x0, y0, w, h, on, dx, dy }, a home's door opening
 * (preservehome.js doorOpening) in the home's frame drawn at dx, dy: only what shows through it is drawn.
 */
function drawAnimal(cx, put, a, clip = null) {
  const out = a.out; if (!out) return;
  const L = a.live; const pose = a.face ? { ...out.pose, flip: a.face < 0 } : out.pose;
  const f = drawLive(L, pose); const dim = S.night ? (NIGHT_AWAKE.includes(a.id) ? 0.09 : 0.18) : 0;
  const [fx, fy] = where(a); const top = fy - out.lift;
  cx.globalAlpha = a.born ? clamp((performance.now() - a.born) / FADE, 0, 1) : 1;   // arriving on a visit: it fades in
  const s = clamp(1 - out.lift / 30, 0.35, 1); const rx = a.perchW && !a.place ? Math.min(a.foot, a.perchW / 2 + 1) : a.foot;
  if (!a.hideAt && !a.inHome) groundShadow(put, S.night, fx, fy, Math.max(3, rx * s), 2.2 * s, 0.24 * s);   // on the ground under it, smaller and fainter in the air
  if (a.tile.width !== f.w || a.tile.height !== f.h) { a.tile.width = f.w; a.tile.height = f.h; }
  const X = fx - f.anchor[0]; const Y = top - f.anchor[1]; a.at = { X, Y, fx, top };
  let data = dim ? nightTint(f.data, dim) : f.data; a.peek = null;
  if (a.hideAt) { const hid = hideFrame({ w: f.w, h: f.h, data }, X, Y, a.hideAt); data = hid.data; a.peek = hid.box; if (hid.box) a.peekLast = hid.box; } else a.peekLast = null;   // behind scenery: only what shows past it (peekLast: what showed last, still tappable while a pose ducks it)
  if (clip) data = clipTo(data, f.w, f.h, X - clip.dx - clip.x0, Y - clip.dy - clip.y0, clip);
  a.tile.getContext('2d').putImageData(new ImageData(data, f.w, f.h), 0, 0);
  cx.drawImage(a.tile, X, Y);
  a.hit = a.hideAt ? null : { X, Y, w: f.w, h: f.h, data }; S.drawn?.push(a);
  if (!a.hideAt) {
    const sp = fxPixels(L, pose);   // hearts, z's, a fly, a tongue
    for (let i = 0; i < sp.length; i += 5) put(X + sp[i], Y + sp[i + 1], `rgb(${lean(sp[i + 2], 0, dim)},${lean(sp[i + 3], 1, dim)},${lean(sp[i + 4], 2, dim)})`);
  }
  cx.globalAlpha = 1;
  // where a tap finds it: the animal's own size, at least 32 CSS px each way (hidden: only what shows of it, the hide game's own tap)
  const most = Math.ceil(32 / (S.k || 1));
  if (clip) { const [x0, y0, x1, y1] = opaqueBox([{ w: f.w, h: f.h, data }]); a.box = x1 < 0 ? null : grow([X + x0, Y + y0, x1 - x0 + 1, y1 - y0 + 1], most); return; }   // in a doorway: what shows of it
  const w = Math.max(most, Math.round(L.geom.w * L.k) + 4); const h = Math.max(most, Math.round(L.geom.h * L.k) + 4);
  a.box = a.hideAt ? null : [Math.round(fx - w / 2), top - h + 2, w, h];
}

/** A box [x, y, w, h] grown about its middle to at least `most` each way. */
const grow = ([x, y, w, h], most) => { const W = Math.max(w, most); const H = Math.max(h, most); return [Math.round(x - (W - w) / 2), Math.round(y - (H - h) / 2), W, H]; };

/** A frame's RGBA bytes (w x h) with only the pixels on mask m ({ w, h, on }) kept, the frame's top left corner at (ox, oy) in the mask. */
function clipTo(data, w, h, ox, oy, m) {
  const out = new Uint8ClampedArray(data);
  for (let v = 0; v < h; v += 1) {
    for (let u = 0; u < w; u += 1) {
      const o = 4 * (v * w + u); if (!out[o + 3]) continue;
      const x = u + ox; const y = v + oy;
      if (x < 0 || y < 0 || x >= m.w || y >= m.h || !m.on[y * m.w + x]) out[o + 3] = 0;
    }
  }
  return out;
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
  if (S.rubbed && performance.now() - S.rubbed < 400) { S.rubbed = 0; return; }   // the end of a rub or a drag, not a tap
  if (S.view?.wide) { sounds.tap(); seeAll(false, x); return; }   // everyone showing: back up close, there
  const hid = life.hide?.a;
  if (hid?.hideAt) { if (onPeek(hid, x, y)) hideFound(); else { sounds.tap(); say('Where did it go?', 2500); } return; }   // hide and seek: every tap looks for it
  if (S.wild?.hideAt && onPeek(S.wild, x, y)) { tapWild(); return; }
  if (life.own && lifeTap(x, y, true)) return;
  // an animal's own pixels (front to back), the gift and the find, a home's pixels, then the animals' boxes (preserveplay.js tapPick)
  const homes = S.homes.filter((h) => h.look === 'color' && h.org && h.art.solid).map((h) => ({ h, hit: { ...h.art.solid, X: h.org[0], Y: h.org[1] } }));
  const pick = tapPick(x, y, [...S.drawn].reverse(), homes);
  if (!(pick?.kind === 'animal' && pick.by === 'pixel') && life.own && lifeTap(x, y, false)) return;
  if (pick?.kind === 'animal') { const a = pick.item; sounds.tap(); a.poke = true; if (!a.wild) S.pending = { id: a.id, at: performance.now() }; return; }
  if (pick?.kind === 'home' && tapHome(pick.item.h)) return;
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
  goTo(a, home, () => { Object.assign(a, { place: null, face: 0, inHome: null, inDoor: false, bubble: null, hideAt: null }); then?.(); });
}
/** Into its home's doorway: to the doorway's floor, then (only what shows through the opening drawn) slowly to `to`, then then() runs. */
function intoDoor(a, to, then = null) {
  const H = a.home;
  goTo(a, H.door, () => { a.inDoor = true; goTo(a, to, then, { speed: 30, face: H.face }); });
}
/** Out of its home's doorway, back up to the doorway's floor, then then() runs (drawn whole again). */
function outOfDoor(a, then) {
  if (!a.inDoor) { then(); return; }
  goTo(a, a.home.door, () => { a.inDoor = false; then(); }, { speed: 30, face: a.home.face });
}
const later = (a, ms, fn) => { a.later = { at: performance.now() + ms, fn }; };

/** A seeded random source for an animal's day visits home. */
function dice(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const VISIT_EVERY = [40000, 80000];   // ms between visits home by day: about once a minute
const VISIT_STAY = [3000, 5500];      // ms it stays

/**
 * An animal's home life, when its page's home stands in the panel: { id, color (the home is alive
 * here: it has moved in), door [x, y] its doorway's floor, at [x, y] where its feet go to peek out
 * of the doorway and bedAt to sleep in it (by a ghost: its own place beside it, where it camps),
 * face, outline (the home's outline for its thought bubble by a ghost), next (ms: its next visit by
 * day), visit (null, 'going', 'there', 'out', 'back'), bed (asleep for the night) }. Null when its
 * home is not in the panel. A doorway with an opening (a burrow, a hollow) shows only what is in
 * it (inDoor): the animal's top at the opening's top, and one wider than the opening has its head in
 * the middle of it, the rest of it inside. At bedtime the one of a colored home that fits its
 * doorway (castOf bed 'door') sleeps in it; the others sleep at their own places beside the home (BED_DX moves a few a little).
 */
function homeLifeOf(kid, a) {
  const h = S.homes.find((x) => x.id === pageFor(a.id).home); if (!h) return null;
  const roll = dice(brainSeed(kid.id, a.id, S.salt + 3));
  const gap = () => VISIT_EVERY[0] + roll() * (VISIT_EVERY[1] - VISIT_EVERY[0]);
  const base = { id: h.id, roll, gap, next: performance.now() + gap(), visit: null, bed: false };
  if (h.look === 'color' && h.art.door) {
    const [x, y] = doorPlace(h, h.art.box, h.art.door); const face = Math.sign(a.x - x) || 1; const o = h.art.open;
    const inIt = (pose) => {   // where its feet go for its top to be at the opening's top, its head in the middle of it when it is wider
      if (!o) return [x, y];
      const f = drawLive(a.live, { ...pose, flip: face < 0 }); const [x0, y0, x1] = opaqueBox([f]); if (x1 < 0) return [x, y];
      const dx = h.x - Math.round((h.art.box[0] + h.art.box[2]) / 2); const dy = h.y - h.art.box[3];
      const head = a.live.geom.top[0] * a.live.k;
      return [x1 - x0 + 1 > o.w - 2 ? Math.round(dx + o.x0 + o.w / 2 - face * head) : x, Math.max(y, Math.round(dy + o.y0 + 1 - (y0 - f.anchor[1])))];
    };
    const bed = inIt(sleepPose(a.live));
    return { ...base, color: true, door: [x, y], at: inIt({}), bedAt: [bed[0] + (BED_DX.door[a.id] || 0), bed[1]], aside: clamp(BED_DX.spot[a.id] || 0, a.room[0], a.room[1]), face };
  }
  let outline = null; try { outline = homeOutline(pageFor(h.id)); } catch { outline = null; }
  return { ...base, color: false, at: [a.x, a.y], face: Math.sign(h.x - a.x) || 1, outline };
}
/** An animal's pose a while into its sleep (where a doorway sleeper lies is fitted to it). */
function sleepPose(L) {
  const b = new LiveBrain(L, 3); let out = b.update(0, { travels: false, asleep: true });
  for (let i = 0; i < 40; i += 1) out = b.update(1 / 12, { travels: false, asleep: true });
  return out.pose;
}
/** Is the animal in a wish game, or wished on and the kid can play it now? It stays put then. */
const playing = (a) => life.hide?.a === a || life.trick?.a === a || (life.open && life.wish?.a === a) || S.card === a.id || a.held;
/** Is another animal of the same home on a visit to it now? One goes at a time. */
const homeBusy = (a) => S.animals.some((b) => b !== a && b.home?.id === a.home.id && b.home.visit);

/** Each frame: bedtime in its doorway or beside its home (or its home's ghost), and by day now and then a visit home. */
function homeTick(a, now) {
  const H = a.home; if (!H || a.trip) return;
  if (a.asleep) {
    if (H.bed || H.visit === 'out' || life.hide?.a === a) return;
    const door = H.color && a.bed === 'door'; const perched = a.moves === 'perch' && a.bed === 'perch';
    Object.assign(a, { place: door ? [...H.bedAt] : perched ? null : [a.x + (H.color ? H.aside : 0), a.y], face: door ? H.face : perched ? 0 : H.color ? 0 : H.face, inHome: door ? H.id : null, inDoor: door, bubble: null });   // no dreams of home drawn at bedtime
    H.bed = true; H.visit = null; S.dirty = true;
    return;
  }
  const home = () => { H.visit = 'back'; a.bubble = null; outOfDoor(a, () => goBack(a, () => { H.visit = null; H.next = performance.now() + H.gap(); })); };
  if (H.bed) { H.bed = false; home(); return; }   // morning
  if (H.visit === 'there' && now > H.until) { home(); return; }
  if (!H.visit && now > H.next && !playing(a)) { if (homeBusy(a)) H.next = now + H.gap() / 4; else homeVisit(a); }
}
/** It goes home: into its doorway to peek out a few seconds, or to sit at its place by its home's ghost with the home in a thought bubble. */
function homeVisit(a) {
  const H = a.home; H.visit = 'going';
  const there = () => {
    H.visit = 'there'; H.until = performance.now() + VISIT_STAY[0] + H.roll() * (VISIT_STAY[1] - VISIT_STAY[0]); a.face = H.face;
    if (!H.color) { a.bubble = H.outline; a.want = a.moves === 'walk' && actsFor('walk', a.live.geom).includes('sit') ? 'sit' : 'idle'; }
  };
  if (H.color) { a.inHome = H.id; intoDoor(a, H.at, there); } else goTo(a, H.at, there);
}
/** Is panel pixel (x, y) on a home's picture? */
function onHome(h, x, y) {
  const [x0, y0, x1, y1] = h.art.box; const dx = h.x - Math.round((x0 + x1) / 2); const dy = h.y - y1;
  return x >= x0 + dx && x <= x1 + dx && y >= y0 + dy && y <= y1 + dy;
}
/** A colored home tapped: an animal that lives there runs to its door and peeks out, or pops out when it is in. */
function tapHome(h) {
  const mine = S.animals.filter((b) => b.home?.id === h.id && b.home.color && life.hide?.a !== b && life.trick?.a !== b);
  const a = mine.find((b) => b.inHome === h.id) || (mine.some((b) => b.home.visit) ? null : mine.find((b) => !b.asleep)); if (!a) return false;
  const H = a.home; sounds.tap();
  if (a.inHome === h.id && (H.bed || H.visit === 'there')) {
    H.visit = 'out'; a.inHome = h.id;
    outOfDoor(a, () => goTo(a, [H.door[0], Math.min(HOLLOW.ground[1], H.door[1] + 8)], () => {
      a.inHome = null; a.poke = a.asleep; if (!a.asleep) a.want = 'happy';
      later(a, 1800, () => {
        if (a.asleep) { H.bed = false; H.visit = null; a.inHome = h.id; intoDoor(a, H.bedAt, () => { a.face = H.face; }); return; }   // back in to sleep
        H.bed = false; H.visit = 'back'; goBack(a, () => { H.visit = null; H.next = performance.now() + H.gap(); });
      });
    }, { speed: 60 }));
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
  if (life.hide?.a === a) S.follow = a;   // hide and seek: the view follows the dash
  Object.assign(a, { inHome: null, inDoor: false, bubble: null, peekAt: 0, more: 0 });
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
  const a = w.a; a.size = bodyBox(a.live);
  if (a.home?.visit) { a.home.visit = null; a.inHome = null; a.inDoor = false; a.bubble = null; }
  life.hide = { a, spots: hideRound(kid.id, a.id, life.day, a.t.size), i: 0, found: 0 };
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

/** The trick wish begins: the animal shows its sequence, one act after another, a number over each. */
function trickStart() {
  const w = life.wish; const kid = kidById(S.kidId); if (!w || !kid) return;
  const a = w.a;
  if (a.home?.visit) { a.home.visit = null; a.inHome = null; a.inDoor = false; a.bubble = null; if (a.place) goBack(a); }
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
/** An act's picture for its button: the animal at its act's most telling moment (craftlive.js actPose), cut to what tells that act apart (preserveplay.js trickPicture). */
function actPicture(a, act) {
  const pose = actPose(a.live, act);
  return trickPicture(drawLive(a.live, pose), drawLive(partsOf(a), pose), a.t, act);
}
/** The three trick buttons under the panel while a trick is played (pressable once it is the kid's turn). */
function fillTrick() {
  const slot = S.el?.closest('.screen')?.querySelector('.pv-tray-slot'); const T = life.trick; if (!slot) return;
  if (!T) { if (slot.dataset.for?.startsWith('trick')) { slot.replaceChildren(); slot.dataset.for = ''; } return; }
  if (slot.dataset.for !== `trick|${T.a.id}`) {
    slot.dataset.for = `trick|${T.a.id}`;
    const row = document.createElement('div'); row.className = 'pv-tricks'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Copy the trick');
    for (const act of tricksOf(T.a.id, T.a.moves)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pv-trick'; b.dataset.trick = act;
      let f = null; try { f = actPicture(T.a, act); } catch { f = null; }
      if (f) b.append(pixelCanvas(f.data, f.w, f.h, Math.round((56 * f.w) / Math.max(f.w, f.h)), 6));   // as big as fits 56 CSS px each way: a close crop bigger than a whole animal
      const tag = document.createElement('span'); tag.textContent = trickWord(T.a.id, act); b.append(tag);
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
  const long = hollowLong(t); let live = null; try { live = livePuppet(paperLook(partMasks(t, long)), t, long); } catch { live = null; }
  if (!live) return;
  const moves = t.moves === 'hop' || t.moves === 'perch' ? t.moves : 'walk'; const size = bodyBox(live); const out = hideOut(v.hide, size);
  const a = { id: v.id, wild: true, moves, spot: 'wild', lane: 0, x: out.x, y: out.y, room: [0, 0], travels: moves !== 'perch', t, live, brain: new LiveBrain(live, brainSeed(kid.id, v.id, S.salt)), out: null, tile: canvasOf(1, 1), box: null, foot: footOf(drawLive(live)), asleep: sleeps(v.id, new Date()), poke: false, born: 0, size };
  roam(a);
  if (!v.met) { const p = hidePlace(v.hide, size); Object.assign(a, { place: [p.x, p.y], face: p.face, hideAt: v.hide, peekAt: performance.now() + 1500 }); }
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
const ROW = [4, 4];   // the heart row's top left corner, in the view (up close) or the panel (everyone)
const ROW_PAD = 3;    // the heart row's canvas reaches this far past the row (a heart popping in)
const ROW_W = 4 * HEART.step + HEART.w + 2 * ROW_PAD; const ROW_H = HEART.h + 2 * ROW_PAD;
const JUMP = { walk: 'pounce', hop: 'leap', perch: 'flap' };
/** How an animal goes for a snack: its kind's jump (JUMP) when its body has it, else a trot (a heron does not pounce). */
const jumpOf = (a) => (actsFor(a.moves, a.live.geom).includes(JUMP[a.moves]) ? JUMP[a.moves] : 'trot');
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
  if (a.moves === 'perch') return { x: a.x - 4, y: a.floor ?? a.y };   // on the ground under its perch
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
  glideTo(where(w.a)[0]);   // the game begins: the view glides to the animal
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
const partsOf = (a) => (a.set.parts ||= livePuppet(partLook(partMasks(a.t, a.live.long)), a.t, a.live.long));
/** What is under panel pixel (x, y) of a pat-wishing animal: 'spot' (today's spot), 'off' (another part) or null. */
function partUnder(a, x, y) {
  if (!a.at || !a.out || !life.spot) return null;
  const i = partAt(drawLive(partsOf(a), a.out.pose), x - a.at.X, y - a.at.Y);
  return i < 0 ? null : life.spot.parts.includes(a.t.parts[i].id) ? 'spot' : 'off';
}

function onDown(e) {
  S.down = { x: e.clientX, y: e.clientY, far: 0 };
  if (S.view?.wide || S.card) return;
  const w = life.wish;
  if (life.own && w && w.k === 'pat' && life.open) {   // a pat: a finger on the wishing animal rubs it
    const [x, y] = panelAt(e); const b = w.a.box;
    if (b && x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3]) {
      life.rubbing = true; S.down.rub = true; w.a.held = true; w.a.want = 'idle';   // it holds still to be patted
      life.rub = { ...rubStart(), n: life.rub.n };
      try { S.cv.setPointerCapture(e.pointerId); } catch { /* a pointer the page cannot hold */ }
      onRub(e);
      return;
    }
  }
  // anywhere else a drag pans: the mouse's (a finger pans the stage itself), or a finger's while the panel keeps fingers (a pat wish open)
  if (e.pointerType === 'mouse' ? e.button === 0 : S.cv.style.touchAction === 'none') {
    S.down.pan = S.el.scrollLeft;
    try { S.cv.setPointerCapture(e.pointerId); } catch { /* a pointer the page cannot hold */ }
  }
}
function onRub(e) {
  if (S.down) S.down.far = Math.max(S.down.far, Math.hypot(e.clientX - S.down.x, e.clientY - S.down.y));
  if (S.down?.pan != null) {   // dragging the view
    if (S.down.far > 3) { S.glide = null; S.follow = null; S.el.classList.add('panning'); S.el.scrollLeft = S.down.pan - (e.clientX - S.down.x); }
    return;
  }
  const w = life.wish;
  if (!life.rubbing || !w || w.k !== 'pat') return;
  const [x, y] = panelAt(e);
  const r = rubMove(life.rub, x, y, partUnder(w.a, x, y)); life.rub = r.rub;
  const act = w.a.out?.act;
  if (r.wrong) { w.a.want = 'shake'; say('Not there... try somewhere else!', 2500); } else if (act !== 'idle' && act !== 'shake' && act !== 'happy') w.a.want = 'idle';
  if (r.stroke) { S.dirty = true; if (life.rub.n >= STROKES) grant(); }
}
function onUp(e) {
  if (S.down?.far > (S.down?.rub ? 3 : 10)) S.rubbed = performance.now();   // the click that ends a rub (or a drag) is not a tap
  if (e?.type === 'pointercancel' && !S.down?.rub) { S.glide = null; S.follow = null; }   // the browser took the finger: it pans the stage
  S.el?.classList.remove('panning');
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
  const ax = where(w.a)[0];   // the animal up close and in view, to throw at
  if (S.view?.wide) seeAll(false, ax); else if (S.view && sideOf(ax, S.view.x, spanOf(), spanOf() / 5)) glideTo(ax);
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
  if (!T.near && within(p, m, NEAR)) { T.near = true; if (!T.bonk) a.want = jumpOf(a); }
  if (T.bonk && within(p, m, CATCH)) {   // off its nose and down
    T.th = bounceOff(p, T.th.vx); T.at = now; T.bonk = false; T.bonked = true;
    a.want = 'shake'; say('Bonk! Right off its nose. Try again!', 2500);
    return;
  }
  if (T.near && !T.bonk && !T.bonked && (within(p, m, CATCH + 4) || a.out?.act === jumpOf(a))) { T.home = { from: p, at: now }; return; }
  const falling = T.th.vy + GRAVITY * t > 0; const floor = clamp((a.floor ?? a.y) + 3, HOLLOW.ground[0], HOLLOW.H - 3);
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
  const w = life.wish; const now = performance.now(); const wide = Boolean(S.view?.wide);
  for (const a of everyone()) {   // a camping animal dreams of its home (by day: at bedtime the Hollow is quiet)
    if (S.bed || !a.bubble?.w || !a.out) continue;
    const [hx, hy] = headOf(a, 'top'); paintHomeBubble(put, a.bubble, [clamp(hx, 12, HOLLOW.W - 12), clamp(hy - 2, 26, HOLLOW.H - 4)], { night: S.night });
  }
  const T = life.trick;
  if (T?.phase === 'show' && !T.gap && T.seen && !wide) { const [hx, hy] = headOf(T.a, 'top'); paintNumber(put, T.i + 1, [clamp(hx, 7, HOLLOW.W - 7), clamp(hy - 3, 13, HOLLOW.H)], { night: S.night }); }
  if (w && w.a.out && !w.a.asleep && !life.fly && !life.wait && !life.hide && !life.trick && !w.a.place && !wide) {
    const [hx, hy] = headOf(w.a, 'top'); const tip = [clamp(hx, 9, HOLLOW.W - 9), clamp(hy - 2, 25, HOLLOW.H - 4)];
    const sn = w.k === 'snack' ? snackOf(w.a) : null;
    const inn = paintWish(put, w.k, tip, { night: S.night, dim: !life.open, icon: !sn || sn.berry });
    if (sn && !sn.berry) { cx.globalAlpha = life.open ? 1 : 0.45; cx.drawImage(sn.cv, inn.x + ((inn.w - sn.w) >> 1), inn.y + ((inn.h - sn.h) >> 1)); cx.globalAlpha = 1; }
    life.bubble = [inn.x - 3, inn.y - 3, 15, 22];
  }
  if (life.placing && !wide) {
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
  if (wide) {   // everyone: the heart row in the panel's corner (up close it has its own canvas, pinned to the view: paintRow)
    paintHearts(put, ROW, life.shown, { night: S.night, ring: true });
    if (life.pop) paintHeartPop(put, [ROW[0] + life.pop.i * HEART.step, ROW[1]], Math.min(2, Math.floor((now - life.pop.at) / 110)), { night: S.night });
  }
  if (life.fly) {   // to its place in the row, wherever the view is
    const u = clamp((now - life.fly.at) / 700, 0, 1); const e = u * u * (3 - 2 * u); const [x0, y0] = life.fly.from; const x1 = (wide ? 0 : Math.round(S.view?.x || 0)) + ROW[0] + life.fly.i * HEART.step; const y1 = ROW[1];
    paintHeart(put, [Math.round(x0 - 4 + (x1 - x0 + 4) * e), Math.round(y0 - 10 + (y1 - y0 + 10) * e - 18 * Math.sin(Math.PI * u))], true, { night: S.night });
  }
}

/** The heart row up close: its own canvas over the stage's top left corner, so it stays put as the stage scrolls (painted again only when it changes). */
function paintRow(now) {
  const c = S.row; if (!c || S.view?.wide) return;
  const pop = life.pop ? Math.min(2, Math.floor((now - life.pop.at) / 110)) : -1;
  const sig = `${life.shown}|${life.pop?.i}|${pop}|${S.night}`; if (sig === S.rowSig) return;
  S.rowSig = sig;
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const put = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  paintHearts(put, [ROW_PAD, ROW_PAD], life.shown, { night: S.night, ring: true });
  if (life.pop) paintHeartPop(put, [ROW_PAD + life.pop.i * HEART.step, ROW_PAD], pop, { night: S.night });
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
  for (const b of who.querySelectorAll('[data-pv-tile]')) { const id = b.dataset.pvTile; const f = tilePicture(kid, id, b.classList.contains('on'), showcaseOf(kid, id)); if (f) b.replaceChildren(pixelCanvas(f.data, f.w, f.h, room, 2)); }
  who.onclick = (e) => { const b = e.target.closest('[data-pv-tile]'); if (b) tapTile(b.dataset.pvTile, b.classList.contains('on'), Boolean(b.dataset.away)); };
  showHint(new Date());
}
/** An animal's puppet at LIVE_LONG for its tile, as one animal alone shows: the panel's own when it is that size. */
function showcaseOf(kid, id) {
  const set = puppetOf(kid, id); if (!set) return null;
  if (set.live.long === LIVE_LONG) return set.live;
  try { set.show ||= livePuppet(set.look, set.t); } catch { return null; }
  return set.show;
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
