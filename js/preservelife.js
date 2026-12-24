// Oak Hollow's daily life (craftpreserve.js shows it): wishes, the shared heart row and its
// gifts, decorations, the daily find, wild visitors and moving in. Pure rules, no DOM. Every
// draw is seeded from the kid's id and the day (and the page where it says), so it is the same
// all day on every device and different tomorrow. Days are the game's day strings ('2026-12-21').
//
// Wishes: up to WISHES_PER_DAY a day, drawn once from the animals living in the panel (castOf
// order) and kept in kid.craft.wishes = { d, list: [{ p: pageId, k: kind, ok: 0|1 }] }, so they
// do not shuffle when another animal comes alive. Never two of one kind in a day; each living
// animal gets one before any gets a second. Kinds: a tossed snack, a pat on today's favorite spot
// (patSpot), hide and seek behind scenery (hideRound, HIDES) and "copy me" tricks (trickSequence,
// trickLength by friendship).
//
// A granted wish adds one friendship to its animal (kid.craft.pages[id].h, never reset) and one
// heart to the Hollow's shared row (kid.craft.hearts, 0 to 4). The fifth heart empties the row
// into a gift, kid.craft.gift = { d, from, kind: 'decor'|'page', id, c } (giftFor: a decoration
// first, then a page and a decoration by turns, a page only while an Oak Hollow page is missing
// from the rack). While a gift waits unopened, wishes still count: the row fills and holds at
// five (gift.next names the animal that filled it), and opening the gift empties the full row
// into the next gift at once. openGift finds a page (pages[id] = { f, p, v: 'gift' }, as
// craftrack.js findPages writes) or stands a decoration on a free spot (kid.craft.decor[id] =
// { c: color variant, s: spot id, d: day }; a gift of an owned one repaints it) and counts
// kid.craft.gifts.
//
// The daily find: one small nature thing tucked at a FIND_SPOTS place (never yesterday's), one
// the kid has none of first; taking it counts kid.craft.finds[id] and sets kid.craft.findDay.
// Wild visitors: on about two days in five an Oak Hollow animal whose page is not on the rack
// peeks from a HIDES spot; meeting it finds its page (v: 'visitor'). Wishes, the find, gifts and
// the visitor wait for today's chores (rewardsOpen); looking never does.
//
// Sync (store.js DEEP craft: 3): wishes.d and wishes.list, gift's fields, each decor and finds
// entry and each page entry travel as fields of their own; hearts, gifts and findDay are plain
// fields. One kid plays on one tablet, so none is a merged count.

import { PAGES } from './craftpages.js';
import { rackPages } from './craftrack.js';
import { isAlive } from './craftalive.js';
import { preserveOpen } from './craftrules.js';

// ---------- seeded draws ----------

/** A seeded random source (0 <= r() < 1) for a key: FNV-1a of the key's parts, then mulberry32. */
function rand(...key) {
  let h = 2166136261;
  for (const ch of key.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let s = h >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (list, r) => list[Math.floor(r() * list.length)];
function shuffle(list, r) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/** Days since 1970-01-01 of a day string. */
const dayNumber = (day) => { const [y, m, d] = String(day).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };

const craftOf = (kid) => { kid.craft ||= {}; return kid.craft; };
const oakPages = (pages) => pages.filter((p) => p.zone === 'oak');
/** Oak Hollow pages not on the kid's rack (craftrack.js rackPages), in page order. */
const missingPages = (kid, pages) => {
  const on = new Set(rackPages(kid, pages).map((p) => p.id));
  return oakPages(pages).filter((p) => !on.has(p.id));
};

// ---------- wishes ----------

export const WISHES_PER_DAY = 3;
export const WISH_KINDS = ['snack', 'pat', 'hide', 'trick'];
export const HEARTS_FOR_GIFT = 5;

/**
 * Today's wishes: { d, list: [{ p, k, ok }] }. The kept list when kid.craft.wishes is today's;
 * otherwise a fresh draw from alive (page ids of the animals living in the panel now, in panel
 * order): WISHES_PER_DAY wishes of different kinds, the animals in a seeded order so each gets
 * one before any gets a second; an empty list with no animal. Writes nothing.
 */
export function wishesToday(kid, day, alive = []) {
  const kept = kid?.craft?.wishes;
  if (kept?.d === day && Array.isArray(kept.list)) return { d: kept.d, list: kept.list };
  const animals = [...new Set(alive)];
  if (!animals.length) return { d: day, list: [] };
  const r = rand(kid?.id, 'wishes', day);
  const kinds = shuffle(WISH_KINDS, r).slice(0, WISHES_PER_DAY);
  const order = shuffle(animals, r);
  return { d: day, list: kinds.map((k, i) => ({ p: order[i % order.length], k, ok: 0 })) };
}

/** Keeps today's draw (wishesToday) unless today's list is there already. An empty draw is not kept. Returns whether it wrote. */
export function startWishes(kid, day, alive = []) {
  if (!kid || kid.craft?.wishes?.d === day) return false;
  const w = wishesToday(kid, day, alive);
  if (!w.list.length) return false;
  craftOf(kid).wishes = { d: day, list: w.list.map((x) => ({ ...x })) };
  return true;
}

/** The first of today's kept wishes not granted yet: { i, p, k, ok }, or null. */
export function openWish(kid, day) {
  const w = kid?.craft?.wishes;
  if (w?.d !== day || !Array.isArray(w.list)) return null;
  const i = w.list.findIndex((x) => x && !x.ok);
  return i < 0 ? null : { i, ...w.list[i] };
}

/**
 * Wish i of today is granted: it is marked ok, its animal's friendship (pages[p].h) and the shared
 * row (hearts) go up by one. The fifth heart empties the row into a gift from that animal
 * (giftFor). With a gift waiting the row fills and holds at HEARTS_FOR_GIFT, and the gift notes
 * who filled it (next), for openGift. Returns { hearts, gift: the gift that came now or null },
 * or null (nothing written) for a wish of another day, one already granted or none.
 */
export function grantWish(kid, day, i, pages = PAGES) {
  const w = kid?.craft?.wishes;
  const wish = w?.d === day && Array.isArray(w.list) ? w.list[i] : null;
  if (!wish || wish.ok) return null;
  const c = kid.craft;
  w.list = w.list.map((x, j) => (j === i ? { ...x, ok: 1 } : x));
  c.pages ||= {};
  const e = c.pages[wish.p] || {};
  c.pages[wish.p] = { ...e, h: (Number(e.h) || 0) + 1 };
  const hearts = (Number(c.hearts) || 0) + 1;
  let gift = null;
  if (c.gift) {
    c.hearts = Math.min(HEARTS_FOR_GIFT, hearts);
    if (c.hearts >= HEARTS_FOR_GIFT && !c.gift.next) c.gift = { ...c.gift, next: wish.p };
  } else if (hearts >= HEARTS_FOR_GIFT) {
    c.hearts = 0;
    gift = c.gift = { d: day, from: wish.p, ...giftFor(kid, day, pages) };
  } else c.hearts = hearts;
  return { hearts: c.hearts, gift };
}

/** An animal's friendship: every wish of its granted, never reset. */
export const friendship = (kid, pageId) => Number(kid?.craft?.pages?.[pageId]?.h) || 0;

// ---------- gifts and decorations ----------

/** The decorations a gift can bring; on: the kind of spot it stands on. */
export const DECOR = [
  { id: 'mushrooms', name: 'Mushroom ring', on: 'ground' },
  { id: 'birdbath', name: 'Bird bath', on: 'ground' },
  { id: 'lantern', name: 'Lantern', on: 'ground' },
  { id: 'flowers', name: 'Flower patch', on: 'ground' },
  { id: 'bench', name: 'Little bench', on: 'ground' },
  { id: 'stones', name: 'Stepping stones', on: 'ground' },
  { id: 'birdhouse', name: 'Bird house', on: 'tree' },
  { id: 'pinwheel', name: 'Pinwheel', on: 'ground' },
];
/** How many color variants each decoration has (c: 0, 1, 2). */
export const DECOR_COLORS = 3;

/**
 * Where decorations stand, in panel pixels (preserveart.js HOLLOW): x, y the decoration's bottom
 * middle. Ground spots stand on the feet rows clear of the home plots' doorways, never behind a
 * home (a HOME_LONG home on its plot), and clear of the old oak's trunk, the stump, the pond and
 * the signs, 20 or more pixels apart; tree spots are on the old oak at the panel's left edge (its
 * trunk, and under its limb).
 */
export const SPOTS = [
  { id: 'oak-foot', x: 20, y: 168, on: 'ground' },
  { id: 'den-sign', x: 46, y: 176, on: 'ground' },
  { id: 'den-left', x: 70, y: 172, on: 'ground' },
  { id: 'den-right', x: 132, y: 176, on: 'ground' },
  { id: 'fern-path', x: 154, y: 168, on: 'ground' },
  { id: 'meadow', x: 172, y: 180, on: 'ground' },
  { id: 'log-meadow', x: 250, y: 176, on: 'ground' },
  { id: 'oak-plot', x: 370, y: 172, on: 'ground' },
  { id: 'stump-front', x: 442, y: 170, on: 'ground' },
  { id: 'rocks', x: 490, y: 176, on: 'ground' },
  { id: 'thicket-path', x: 570, y: 178, on: 'ground' },
  { id: 'meadow-east', x: 728, y: 176, on: 'ground' },
  { id: 'pond-path', x: 752, y: 180, on: 'ground' },
  { id: 'trunk', x: 10, y: 70, on: 'tree' },
  { id: 'limb', x: 54, y: 32, on: 'tree' },
];

/** The decoration with this id, or null. */
export const decorById = (id) => DECOR.find((d) => d.id === id) || null;

/** The spots of a decoration's kind that no decoration stands on. */
export function freeSpots(kid, decorId) {
  const d = decorById(decorId);
  if (!d) return [];
  const taken = new Set(Object.values(kid?.craft?.decor || {}).map((e) => e?.s));
  return SPOTS.filter((s) => s.on === d.on && !taken.has(s.id));
}

/**
 * What the next gift is: { kind: 'decor'|'page', id, c (a decoration's color variant; 0 for a
 * page) }. The first gift (none opened yet) is a decoration; then a page and a decoration by
 * turns. A page is an Oak Hollow page not on the kid's rack, only while there is one; a
 * decoration is one not owned yet, its color seeded. With every decoration owned and no page left,
 * a new color of an owned decoration (it repaints it). Seeded by kid, day and gifts opened.
 */
export function giftFor(kid, day, pages = PAGES) {
  const n = Number(kid?.craft?.gifts) || 0;
  const r = rand(kid?.id, 'gift', day, n);
  const missing = missingPages(kid, pages);
  const owned = kid?.craft?.decor || {};
  const fresh = DECOR.filter((d) => !owned[d.id]);
  const page = () => ({ kind: 'page', id: pick(missing, r).id, c: 0 });
  if (n % 2 === 1 && missing.length) return page();
  if (fresh.length) return { kind: 'decor', id: pick(fresh, r).id, c: Math.floor(r() * DECOR_COLORS) };
  if (missing.length) return page();
  const d = pick(DECOR, r);
  const was = Number(owned[d.id]?.c) || 0;
  return { kind: 'decor', id: d.id, c: (was + 1 + Math.floor(r() * (DECOR_COLORS - 1))) % DECOR_COLORS };
}

/**
 * Opens the waiting gift. A page is found ({ f: day, p: 0, v: 'gift' }); a new decoration stands
 * at spot (a spot id from freeSpots), an owned one takes the gift's color and keeps its spot.
 * Counts gifts and clears the gift; when the row filled meanwhile (hearts at HEARTS_FOR_GIFT) the
 * row empties into the next gift at once, from the animal that filled it. Returns what was given,
 * { kind, id, c, from, s (a decoration's spot), repaint, next: the gift now waiting or null }, or
 * null (nothing written) with no gift waiting, an unknown decoration, or a spot that is not free.
 */
export function openGift(kid, day, spot = null, pages = PAGES) {
  const g = kid?.craft?.gift;
  if (!g) return null;
  const c = kid.craft;
  const given = { kind: g.kind, id: g.id, c: Number(g.c) || 0, from: g.from };
  if (g.kind === 'decor') {
    if (!decorById(g.id)) return null;
    const had = c.decor?.[g.id];
    if (had) {
      c.decor[g.id] = { ...had, c: given.c };
      Object.assign(given, { s: had.s, repaint: true });
    } else {
      const at = spot?.id ?? spot;
      if (!freeSpots(kid, g.id).some((s) => s.id === at)) return null;
      c.decor ||= {};
      c.decor[g.id] = { c: given.c, s: at, d: day };
      Object.assign(given, { s: at, repaint: false });
    }
  } else if (g.kind === 'page') {
    c.pages ||= {};
    const e = c.pages[g.id] || {};
    c.pages[g.id] = e.f ? e : { p: 0, ...e, f: day, v: 'gift' };
  } else return null;
  c.gifts = (Number(c.gifts) || 0) + 1;
  delete c.gift;
  if ((Number(c.hearts) || 0) >= HEARTS_FOR_GIFT) {
    c.hearts = 0;
    c.gift = { d: day, from: g.next || g.from, ...giftFor(kid, day, pages) };
  }
  return { ...given, next: c.gift || null };
}

// ---------- the wishes' games ----------

/** The parts each pat spot is: a part with one of these roles (craftpages.js). */
export const PAT_ROLES = { ears: ['ear', 'head'], back: ['body'], tail: ['tail'] };

/**
 * Today's favorite pat spot of an animal: { spot: 'ears'|'back'|'tail', roles: the page's part
 * roles that count for it, parts: those parts' ids }, seeded among the spots the page has (one
 * with a part of the spot's first role: ears only on a page with an ear, its head counting too),
 * or null when it has none.
 */
export function patSpot(kidId, pageId, day, page) {
  const parts = page?.parts || [];
  const has = Object.keys(PAT_ROLES).filter((s) => parts.some((p) => p.role === PAT_ROLES[s][0]));
  if (!has.length) return null;
  const spot = pick(has, rand(kidId, 'pat', pageId, day));
  const mine = parts.filter((p) => PAT_ROLES[spot].includes(p.role));
  return { spot, roles: [...new Set(mine.map((p) => p.role))], parts: mine.map((p) => p.id) };
}

/** The acts a "copy me" trick uses, by how the animal moves (each is in craftlive.js ACTS for that kind). */
export const TRICKS = { walk: ['pounce', 'sit', 'shake'], hop: ['leap', 'croak', 'flycatch'], perch: ['flap', 'swivel', 'wink'] };
/** A page's own "copy me" acts where its kind's do not fit its body (a rabbit does not croak, a heron does not pounce). */
export const PAGE_TRICKS = { 'oak-cottontail': ['leap', 'thump', 'earflick'], 'oak-squirrel': ['leap', 'flick', 'nibble'], 'oak-heron': ['preen', 'sniff', 'shake'] };
/** The three acts of a page's tricks: its own (PAGE_TRICKS), else its kind's (TRICKS). */
export const tricksOf = (pageId, moves) => PAGE_TRICKS[pageId] || TRICKS[moves] || TRICKS.walk;
/** A trick button's word for each act. */
export const TRICK_WORDS = { pounce: 'Pounce', sit: 'Sit', shake: 'Shake', leap: 'Leap', croak: 'Croak', flycatch: 'Catch a fly', flap: 'Flap', swivel: 'Swivel', wink: 'Wink', thump: 'Thump', earflick: 'Ear flick', flick: 'Tail flick', nibble: 'Nibble', preen: 'Preen', sniff: 'Sniff' };
/** A page's own words for an act, where TRICK_WORDS' would be odd for it: a heron's head down to the ground is a peck. */
export const PAGE_TRICK_WORDS = { 'oak-heron': { sniff: 'Peck' } };
/** The word on a page's trick button for an act: its own (PAGE_TRICK_WORDS), else TRICK_WORDS', else the act's name. */
export const trickWord = (pageId, act) => PAGE_TRICK_WORDS[pageId]?.[act] || TRICK_WORDS[act] || act;

/** How long a trick is: 2 acts, 3 at friendship 5 or more, 4 at 10 or more. */
export const trickLength = (friendship = 0) => (friendship >= 10 ? 4 : friendship >= 5 ? 3 : 2);

/** Today's trick for an animal: n of its acts (tricksOf), never one twice in a row; a longer one starts the same. */
export function trickSequence(kidId, pageId, day, moves, n) {
  const acts = tricksOf(pageId, moves);
  const r = rand(kidId, 'trick', pageId, day);
  const out = [];
  while (out.length < n) out.push(pick(acts.filter((a) => a !== out[out.length - 1]), r));
  return out;
}

/**
 * Hiding places behind scenery, in panel pixels (preserveart.js HOLLOW): x, y where the hiding
 * animal's feet are (preserveplay.js hidePlace works out the exact place for an animal's size),
 * peek the way it looks out ('left', 'right' or 'up'), sizes the animal sizes ('s', 'm', 'l') the
 * scenery there really hides (a living animal is 56 pixels long: the sign and the thin near reeds
 * hide none of them, so nobody hides there).
 */
export const HIDES = [
  { id: 'oak', x: 22, y: 148, peek: 'right', sizes: 'sml', front: 'bank' },   // behind the old oak's trunk at the left edge, in front of the earth bank
  { id: 'bank', x: 140, y: 140, peek: 'up', sizes: 'sml' },       // behind the den's earth bank, where it slopes down
  { id: 'sign', x: 350, y: 154, peek: 'left', sizes: '' },        // behind the great oak plot's sign
  { id: 'stump', x: 452, y: 148, peek: 'right', sizes: 'sml' },   // behind the stump
  { id: 'thicket', x: 616, y: 142, peek: 'up', sizes: 'sml', home: 'oak-thicket' },   // behind the thicket's big bush; behind the home there once it is colored (preserveplay.js hideBehind)
  { id: 'reeds', x: 842, y: 176, peek: 'left', sizes: '' },       // in the near reeds at the pond's left end
];

/** The hiding places that hide an animal of this size ('s', 'm' or 'l'; another counts as 'm'). */
export const hidesFor = (size) => HIDES.filter((h) => h.sizes.includes(['s', 'm', 'l'].includes(size) ? size : 'm'));

/** Today's hide and seek for an animal of a size: three different hiding places that hide it, in seeded order. */
export const hideRound = (kidId, pageId, day, size = 'm') => shuffle(hidesFor(size), rand(kidId, 'hide', pageId, day)).slice(0, 3);

// ---------- the daily find ----------

/** The small nature things a kid can find, one a day (the ids are preservedecor.js FIND_IDS, which paints them). */
export const FINDS = [
  { id: 'acorn', name: 'Acorn' },
  { id: 'oakleaf', name: 'Oak leaf' },
  { id: 'feather', name: 'Feather' },
  { id: 'robinegg', name: 'Robin\'s egg' },
  { id: 'snailshell', name: 'Snail shell' },
  { id: 'pinecone', name: 'Pinecone' },
  { id: 'ladybug', name: 'Ladybug' },
  { id: 'clover', name: 'Four-leaf clover' },
  { id: 'riverstone', name: 'River stone' },
  { id: 'mushroom', name: 'Mushroom' },
  { id: 'beetle', name: 'Beetle' },
  { id: 'mapleseed', name: 'Maple seed' },
  { id: 'dandelion', name: 'Dandelion puff' },
  { id: 'twig', name: 'Bird nest twig' },
  { id: 'pebble', name: 'Shiny pebble' },
  { id: 'berries', name: 'Berry sprig' },
  { id: 'walnut', name: 'Walnut' },
  { id: 'robinfeather', name: 'Robin feather' },
  { id: 'moth', name: 'Moth' },
  { id: 'acorncap', name: 'Acorn cap' },
];

/**
 * Where a find is tucked, in panel pixels (its middle): half behind a front grass tuft, at the
 * roots, under a sign, at the reeds. None in the water, behind a home or under a decoration spot.
 */
export const FIND_SPOTS = [
  { x: 31, y: 181 },     // half behind the tuft at the left
  { x: 131, y: 181 },    // half behind a tuft before the den
  { x: 440, y: 181 },    // half behind a tuft before the stump
  { x: 610, y: 181 },    // half behind a tuft before the thicket
  { x: 428, y: 155 },    // by the stump's roots
  { x: 24, y: 151 },     // at the old oak's foot
  { x: 32, y: 163 },     // under the den's sign
  { x: 354, y: 159 },    // under the great oak's sign
  { x: 584, y: 161 },    // under the thicket's sign
  { x: 830, y: 169 },    // under the pond's sign
  { x: 844, y: 180 },    // at the near reeds, the pond's left end
  { x: 950, y: 181 },    // at the reeds by the right edge
  { x: 250, y: 181 },    // half behind a tuft in the meadow past the den
  { x: 494, y: 181 },    // half behind a tuft past the stump
  { x: 723, y: 181 },    // half behind a tuft in the open meadow
  { x: 778, y: 181 },    // half behind a tuft before the pond
];

/** Which FIND_SPOTS place a day uses: each run of as many days as there are places visits every place once, in a seeded order, and never one two days running. */
function findSpotIndex(kidId, day) {
  const N = FIND_SPOTS.length;
  const k = dayNumber(day); const b = Math.floor(k / N);
  const order = (blk) => shuffle([...Array(N).keys()], rand(kidId, 'find-spots', blk));
  const o = order(b);
  if (o[0] === order(b - 1)[N - 1]) [o[0], o[1]] = [o[1], o[0]];
  return o[k - b * N];
}

/** Today's find: { id, x, y }, a thing the kid has none of first (any once all are found); null once taken today. */
export function findToday(kid, day) {
  if (kid?.craft?.findDay === day) return null;
  const have = kid?.craft?.finds || {};
  const fresh = FINDS.filter((f) => !(Number(have[f.id]) > 0));
  const thing = pick(fresh.length ? fresh : FINDS, rand(kid?.id, 'find', day));
  const at = FIND_SPOTS[findSpotIndex(kid?.id, day)];
  return { id: thing.id, x: at.x, y: at.y };
}

/** Takes today's find: counts it in finds and sets findDay. Returns the find, or null (nothing written) once taken today. */
export function takeFind(kid, day) {
  const f = kid && findToday(kid, day);
  if (!f) return null;
  const c = craftOf(kid);
  c.finds ||= {};
  c.finds[f.id] = (Number(c.finds[f.id]) || 0) + 1;
  c.findDay = day;
  return f;
}

// ---------- wild visitors ----------

/** The chance of a wild visitor on a day (doubled, up to MAX_VISIT_CHANCE, when an alive home's own animal is missing). */
export const VISIT_CHANCE = 0.4;
export const MAX_VISIT_CHANCE = 0.8;

/**
 * Today's wild visitor: { id, hide (a HIDES spot that hides its size), met } or null. On about VISIT_CHANCE of days,
 * one Oak Hollow animal page not on the kid's rack, peeking from a seeded hiding spot. When an
 * alive home's own animal is among those missing, the chance doubles and such animals are twice
 * as likely. Once met today it stays (met: true) until the day ends. Null with nothing missing.
 */
export function visitorToday(kid, day, pages = PAGES) {
  const animals = oakPages(pages).filter((p) => p.kind === 'animal');
  const hideOf = (id) => pick(hidesFor(animals.find((p) => p.id === id)?.size), rand(kid?.id, 'visitor-hide', day, id));
  const met = animals.find((p) => kid?.craft?.pages?.[p.id]?.v === 'visitor' && kid.craft.pages[p.id].f === day);
  if (met) return { id: met.id, hide: hideOf(met.id), met: true };
  const missing = missingPages(kid, pages).filter((p) => p.kind === 'animal');
  if (!missing.length) return null;
  const drawn = new Set(missing.filter((p) => p.home && isAlive(kid, p.home)).map((p) => p.id));
  const r = rand(kid?.id, 'visitor', 'oak', day);
  if (r() >= Math.min(MAX_VISIT_CHANCE, VISIT_CHANCE * (drawn.size ? 2 : 1))) return null;
  const weight = (p) => (drawn.has(p.id) ? 2 : 1);
  let u = r() * missing.reduce((s, p) => s + weight(p), 0);
  const who = missing.find((p) => (u -= weight(p)) < 0) || missing[missing.length - 1];
  return { id: who.id, hide: hideOf(who.id), met: false };
}

/** The kid taps today's visitor: its page is found ({ f: day, p: 0, v: 'visitor' }). Returns whether it was (false for any other id). */
export function meetVisitor(kid, day, id, pages = PAGES) {
  const v = kid && visitorToday(kid, day, pages);
  if (!v || v.met || v.id !== id) return false;
  const c = craftOf(kid);
  c.pages ||= {};
  c.pages[id] = { p: 0, ...(c.pages[id] || {}), f: day, v: 'visitor' };
  return true;
}

// ---------- moving in, and when play is open ----------

/** Has this animal moved in: is its home page alive for the kid? */
export function movedIn(kid, pageId, pages = PAGES) {
  const page = pages.find((p) => p.id === pageId);
  return Boolean(page?.home && isAlive(kid, page.home));
}

/** Whether wishes, the find, gifts and the visitor are open today: preserve play (craftrules.js preserveOpen). { open, left, waiting }. */
export const rewardsOpen = (state, kid, day) => preserveOpen(state, kid, day);
