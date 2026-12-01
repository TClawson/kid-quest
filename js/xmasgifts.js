// Presents for a sibling (December event, design-v2 section 5, grown into a gift shop on
// 1 Dec 2026 when the kids asked for nicer presents and to change their minds). Pure rules, no DOM.
//
// From 1 to 24 Dec each kid wraps one present for each sibling's buddy (so with four kids
// everyone gets 3) from a gift shop in three aisles, by price:
//   stocking stuffers (20-60): small accessories, copies of the giver's ornaments, seed packets
//   nice gifts (61-150): hats, glasses, scarves (December outfits too) and small house things
//   big gifts (151-400): furniture for the buddy's house, the fancy outfits, buddy places
// Everything the sibling's buddy doesn't have yet is listed, at its shop price. The 1000-coin
// buddy specials and gem gear are left out. Bigger presents come in bigger boxes.
// Until Christmas Eve the giver can change the present (paying or getting back only the
// difference) or take it back (all the coins back). A parent can wrap one in the 3-year-old's
// name, for free. The present waits wrapped under the sibling's tree and opens from Christmas
// morning (25 Dec) on, all through January.
//
// Where it is kept (both on kid documents, so it syncs; firestore.rules already let any family
// member write any kid document, which the cheers use too):
//   recipient.xmasGifts = { [giftId]: { id, from, fromName, fromBuddy, by?: 'parent', year,
//                                      kind: 'item' | 'color' (before 1 Dec 2026's shop) | 'ornament' | 'seed',
//                                      item, n, cost, shape, paper, at, opened? (the day) } }
//     a present taken back stays as { id, from, year, gone: true }, so a merge can't bring it back
//   giver.xmasSent = { [year]: { [recipientId]: giftId } }   (one per sibling a year)
// A kid's device only loads its own kid, so it writes the present straight onto the sibling's
// document (cloud.js sendGift), like a cheer, and finds a present it wrapped (to change it) in
// the family's buddies (cloud.js watchBuddies xmasGifts).

import { ITEMS, itemById, isWorn, fitsSpecies, addOwned, ownedFor } from './items.js';
import { SEEDS, seedById, gardenOf } from './gardenrules.js';
import { ornamentById, addOrnament, isXmas, GIFT_PAPERS } from './xmas.js';

/** Presents are wrapped (and changed) from 1 to this day of December, and open from OPEN_DAY. */
export const WRAP_LAST = 24;
export const OPEN_DAY = 25;
export const GIFT_MIN = 20;
export const GIFT_MAX = 400;

/** The shop's aisles, by price: the most each one's presents cost. */
export const AISLES = [
  { id: 'stuffer', name: 'Stocking stuffers', icon: '🧦', max: 60 },
  { id: 'nice', name: 'Nice gifts', icon: '🎀', max: 150 },
  { id: 'big', name: 'Big gifts', icon: '🎁', max: GIFT_MAX },
];
export const aisleOf = (cost) => (AISLES.find((a) => cost <= a.max) || AISLES[AISLES.length - 1]).id;

/** What an ornament copy costs, by its rarity. */
const ORN_COST = { common: 20, rare: 40, super: 60 };
/** A seed present: how many packets come in it and what it costs, by the kind of plant. */
export const SEED_GIFT = { flower: { n: 3, cost: 20 }, veg: { n: 2, cost: 25 }, tree: { n: 1, cost: 40 } };
/** The slots a shop item can come from as a present. */
const GIFT_SLOTS = ['hat', 'face', 'neck', 'hand', 'home', 'background'];

/** The box a present comes in (xmasart.js GIFT_SIZE): bigger for a nicer present. */
export function giftShape(kind, cost) {
  const aisle = aisleOf(cost);
  if (aisle === 'big') return 'huge';
  if (aisle === 'nice') return 'big';
  return { ornament: 'round', seed: 'tall' }[kind] || 'small';
}

const year = (day) => String(day).slice(0, 4);
const dom = (day) => Number(String(day).slice(8, 10));

/** Can presents be wrapped or changed today (1-24 Dec)? */
export const canWrap = (day) => isXmas(day) && dom(day) <= WRAP_LAST;

/** Can this present be unwrapped today: from 25 Dec of its year to the end of January. */
export function canUnwrap(gift, day) {
  if (!gift || gift.opened || gift.gone) return false;
  const y = String(gift.year);
  return day >= `${y}-12-${OPEN_DAY}` && day <= `${Number(y) + 1}-01-31`;
}

/** The one present from a giver to a sibling in a year has this id. */
export const giftId = (yr, fromId, toId) => `${yr}-${fromId}-${toId}`;

/** Has giver already wrapped this year's present for this sibling? */
export const giftSent = (giver, toId, day) => Boolean(giver?.xmasSent?.[year(day)]?.[toId]);

/**
 * The present giver wrapped for a sibling this year, from the sibling's presents (to.xmasGifts, a
 * family buddy or a kid), or null (none, taken back, or not synced to this device yet).
 */
export function wrappedFor(giver, to, day) {
  const id = giver?.xmasSent?.[year(day)]?.[to?.id];
  const g = id && to?.xmasGifts?.[id];
  return g && !g.gone && !g.opened ? g : null;
}

/**
 * Did the sibling get the thing inside a wrapped present some other way since (bought it in the
 * shop, say)? Only for things to wear, house things and places: an ornament copy they have turns
 * into tinsel (it may be meant to), and seed packets just add up. to: the sibling as a family buddy.
 */
export function gotAlready(gift, to) {
  if (!gift || gift.gone || gift.opened || (gift.kind !== 'item' && gift.kind !== 'color')) return false;
  return ownedFor({ owned: to?.owned || [], buddyOwned: to?.buddyOwned || {} }, to?.buddy?.species).includes(gift.item);
}

/** A shop item a sibling's buddy could get as a present: on sale for coins, up to GIFT_MAX, no specials. */
function giftable(i, species, has) {
  return Boolean(i && GIFT_SLOTS.includes(i.slot) && i.price && !i.gems && i.price <= GIFT_MAX
    && !i.species && !i.soon && fitsSpecies(i, species) && !has.has(i.id));
}

/** Where a shop item goes: worn by the buddy, in the buddy's house, or a place for the buddy. */
const groupOf = (i) => (isWorn(i) ? 'wear' : i.slot === 'home' ? 'house' : 'place');
const ICON = { wear: '🎀', house: '🛋️', place: '🏞️' };

/**
 * The gift shop for one sibling. giver: the kid (xmas.found). to: the sibling as a family buddy
 * ({ id, buddy, owned, buddyOwned, xmasFound }). Returns [{ kind, item, n, cost, name, icon,
 * aisle, group }], cheapest first: every shop item the sibling's buddy doesn't have (to wear, for
 * the house, or a place), a copy of each of the giver's ornaments (ones the sibling lacks first),
 * and a seed packet of every plant. rand is no longer needed (the shop shows everything).
 */
export function giftCatalogue(giver, to) {
  const species = to?.buddy?.species;
  const has = new Set(ownedFor({ owned: to?.owned || [], buddyOwned: to?.buddyOwned || {} }, species));
  const items = ITEMS.filter((i) => giftable(i, species, has)).map((i) => ({
    kind: 'item', item: i.id, n: 1, cost: i.price, name: i.name, icon: ICON[groupOf(i)], group: groupOf(i),
  }));
  const theirs = new Set(to?.xmasFound || []);
  const mine = [...new Set(giver?.xmas?.found || [])].map(ornamentById).filter((o) => o && o.rarity !== 'star');
  const orns = [...mine.filter((o) => !theirs.has(o.id)), ...mine.filter((o) => theirs.has(o.id))]
    .map((o) => ({ kind: 'ornament', item: o.id, n: 1, cost: ORN_COST[o.rarity], name: o.name, icon: '🎄', rarity: o.rarity, group: 'ornament', theirs: theirs.has(o.id) }));
  const seeds = SEEDS.filter((s) => SEED_GIFT[s.kind]).map((s) => {
    const g = SEED_GIFT[s.kind];
    return { kind: 'seed', item: s.id, n: g.n, cost: g.cost, name: g.n > 1 ? `${s.name}: ${g.n} seed packets` : `${s.name} seed`, icon: s.icon, group: 'seed' };
  });
  const sorted = [...items, ...orns, ...seeds].map((c) => ({ ...c, aisle: aisleOf(c.cost) }));
  return sorted.sort((a, b) => a.cost - b.cost);
}

/** What a choice really costs (from the rules, not the tap), or null when it isn't a real present. */
function costOf(c, to) {
  if (!c) return null;
  if (c.kind === 'item' || c.kind === 'color') {
    const i = itemById(c.item);
    return giftable(i, to?.buddy?.species, new Set()) ? i.price : null;
  }
  if (c.kind === 'ornament') { const o = ornamentById(c.item); return o && o.rarity !== 'star' ? ORN_COST[o.rarity] : null; }
  if (c.kind === 'seed') { const s = seedById(c.item); return s && SEED_GIFT[s.kind] ? SEED_GIFT[s.kind].cost : null; }
  return null;
}
const seedN = (c) => (c.kind === 'seed' ? SEED_GIFT[seedById(c.item)?.kind]?.n || 1 : 1);

/** The coins a giver gets back for a present they wrapped (none for one a parent gave). */
export const refundOf = (old) => (old && !old.gone && old.by !== 'parent' ? Number(old.cost) || 0 : 0);

/**
 * Wrap a present, or change one already wrapped (opts.old: that present, from wrappedFor):
 * checks the window (1-24 Dec), one per sibling a year, that it's a real present, and (unless a
 * parent gives it, for free) that the giver has the coins (a change pays only the difference, so
 * the old present's coins count). Changes the giver (xmasSent; spent goes up by the cost, less
 * the old present's) and returns { gift } to put under the sibling's tree (receiveGift), or
 * { error }. opts: { coins: what the giver has, byParent, old }.
 */
export function wrapGift(giver, to, choice, paper, day, { coins = 0, byParent = false, old = null } = {}) {
  if (!canWrap(day)) return { error: `Presents are wrapped from 1 to ${WRAP_LAST} December.` };
  if (!giver || !to || giver.id === to.id) return { error: 'Who is it for?' };
  const yr = year(day);
  const id = giftId(yr, giver.id, to.id);
  if (giftSent(giver, to.id, day) && !(old && old.id === id && !old.gone)) return { error: 'You already wrapped a present for them this year.' };
  const cost = costOf(choice, to);
  if (cost == null) return { error: 'Pick a present first.' };
  if (choice.kind === 'ornament' && !byParent && !(giver.xmas?.found || []).includes(choice.item)) return { error: 'You can only give a copy of an ornament you have.' };
  const back = old ? refundOf(old) : 0;
  if (!byParent && coins + back < cost) return { error: `That needs ${cost} coins.` };
  const gift = {
    id, from: giver.id, fromName: giver.name || 'Someone', fromBuddy: giver.buddy?.species || 'buddy',
    year: yr, kind: choice.kind === 'color' ? 'item' : choice.kind, item: choice.item, n: seedN(choice), cost,
    shape: giftShape(choice.kind, cost), paper: GIFT_PAPERS.some((p) => p.id === paper) ? paper : 'candy', at: day,
    ...(byParent ? { by: 'parent' } : {}),
  };
  giver.xmasSent = { ...(giver.xmasSent || {}), [yr]: { ...(giver.xmasSent?.[yr] || {}), [to.id]: id } };
  const spend = (byParent ? 0 : cost) - back;
  if (spend) giver.spent = (giver.spent || 0) + spend;
  return { gift, refund: back, spend };
}

/**
 * Take back a present before Christmas Eve is over: all its coins come back (none for one a parent
 * gave) and the sibling can be given another. Changes the giver; returns { gift } (a "gone"
 * marker to put under the sibling's tree in its place, see receiveGift) or { error }.
 */
export function takeBackGift(giver, to, old, day) {
  if (!canWrap(day)) return { error: `Presents can be changed until ${WRAP_LAST} December.` };
  const yr = year(day);
  const id = giftId(yr, giver?.id, to?.id);
  if (!old || old.id !== id || old.gone || old.opened || !giftSent(giver, to.id, day)) return { error: 'There is no present to take back.' };
  const back = refundOf(old);
  const sent = { ...(giver.xmasSent?.[yr] || {}) };
  delete sent[to.id];
  giver.xmasSent = { ...(giver.xmasSent || {}), [yr]: sent };
  if (back) giver.spent = (giver.spent || 0) - back;
  return { gift: { id, from: giver.id, year: yr, gone: true }, refund: back };
}

/** Put a present under a kid's tree (a kid's device does this on the cloud copy instead). */
export function receiveGift(kid, gift) {
  if (!kid || !gift?.id) return false;
  // a present already there is only replaced by a change (or taken back) before it's opened
  const had = kid.xmasGifts?.[gift.id];
  if (had?.opened || (had && JSON.stringify(had) === JSON.stringify(gift))) return false;
  kid.xmasGifts = { ...(kid.xmasGifts || {}), [gift.id]: gift };
  return true;
}

/**
 * Unwrap a present on or after Christmas morning, and get what's inside: something to wear goes
 * to the buddy, a house thing or a place to the kid (one they got meanwhile turns into its coins), an ornament onto the tree (a
 * double turns into tinsel), seed packets into the garden's seed box. Changes the kid. Returns
 * { gift, got: { kind: 'item' | 'ornament' | 'tinsel' | 'seed' | 'coins', item, n, coins } } or null.
 */
export function unwrapGift(kid, id, day) {
  const gift = kid?.xmasGifts?.[id];
  if (!canUnwrap(gift, day)) return null;
  let got;
  if (gift.kind === 'color' || gift.kind === 'item') {
    // something to wear goes to the buddy, a house thing or a place to the kid (addOwned)
    const item = itemById(gift.item);
    if (!item || ownedFor(kid).includes(item.id) || !fitsSpecies(item, kid.buddy?.species)) {
      kid.spent = (kid.spent || 0) - gift.cost;
      got = { kind: 'coins', item: gift.item, coins: gift.cost };
    } else {
      addOwned(kid, item);
      got = { kind: 'item', item: item.id };
    }
  } else if (gift.kind === 'ornament') {
    const r = addOrnament(kid, gift.item);
    got = { kind: r?.kind === 'new' ? 'ornament' : 'tinsel', item: gift.item };
  } else {
    const g = gardenOf(kid);
    g.seeds[gift.item] = (g.seeds[gift.item] || 0) + (gift.n || 1);
    kid.garden = g;
    got = { kind: 'seed', item: gift.item, n: gift.n || 1 };
  }
  kid.xmasGifts = { ...kid.xmasGifts, [id]: { ...gift, opened: day } };
  return { gift, got };
}

/**
 * Siblings a giver wraps for: every other kid in the family. all: family buddies ({ id, name, ... }).
 * Each with sent: whether this year's present is wrapped already.
 */
export function giftList(giver, all, day) {
  return (all || []).filter((b) => b && b.id !== giver.id).map((b) => ({ ...b, sent: giftSent(giver, b.id, day) }));
}
