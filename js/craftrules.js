// The Craft House's rules: what is open for a kid today. Pure logic, no DOM. The house itself
// stands in every village from the first day, with no unlock and no cost (crafthouse.js walks
// it, craftart.js paints it). Taylor's call (2026-12-15, decision 4): making is always open;
// playing in the nature preserve (wishes, sibling visits) waits for today's chores. Each is a
// flag here, so either answer is a one-line change, like LAB_NEEDS_CHORES in musicrules.js.

import { studioOpen } from './musicrules.js';

/** Whether making things (coloring pages, the workbench, the guides) waits for today's chores. */
export const MAKING_NEEDS_CHORES = false;

/** Whether playing in the nature preserve (wishes, sibling visits) waits for today's chores. */
export const PLAY_NEEDS_CHORES = true;

const OPEN = Object.freeze({ open: true, left: 0, waiting: 0 });

/**
 * Whether making is open today: always while MAKING_NEEDS_CHORES is false, otherwise once
 * today's chores are done and checked (studioOpen in musicrules.js, with questDone). Returns
 * { open, left, waiting }: chores still to do, and chores done but waiting for a parent.
 */
export function makingOpen(state, kid, today, needs = MAKING_NEEDS_CHORES) {
  return needs ? studioOpen(state, kid, today) : { ...OPEN };
}

/**
 * Whether playing in the nature preserve is open today: once today's chores are done and
 * checked while PLAY_NEEDS_CHORES (an excused day opens it too), always otherwise. Looking
 * through the back door is always open. Returns { open, left, waiting }.
 */
export function preserveOpen(state, kid, today, needs = PLAY_NEEDS_CHORES) {
  return needs ? studioOpen(state, kid, today) : { ...OPEN };
}

/** How many coloring pages a kid may print on their own in a week, when a parent has not set it. */
export const PAGES_PER_WEEK = 3;
/** The fewest and the most a parent can set. */
export const PAGES_PER_WEEK_MIN = 1;
export const PAGES_PER_WEEK_MAX = 10;

/**
 * The family's weekly sheets per kid (state.settings.craftPagesPerWeek): a whole number from 1 to
 * 10, rounded and kept in bounds; PAGES_PER_WEEK when it is not set or not a number.
 */
export function pagesPerWeek(settings) {
  const raw = settings?.craftPagesPerWeek;
  const v = raw === '' || raw == null ? NaN : Number(raw);
  if (!Number.isFinite(v)) return PAGES_PER_WEEK;
  return Math.min(PAGES_PER_WEEK_MAX, Math.max(PAGES_PER_WEEK_MIN, Math.round(v)));
}

/**
 * How a colored page looks once it comes to life (craftalive.js lookFor): 'A' the kid's real
 * coloring, every stroke and patch (pagescan.js lookA); 'B' one color a part (lookB). The kept
 * picture holds what both need, so changing this changes every animal already alive too.
 */
export const CRAFT_LOOK = 'A';

/**
 * How many pixels long a living animal is, its long side, wherever it lives in the game (the
 * reveal, the page rack, the parents' test): chunky, like the game's own pixel art. The scan
 * itself is kept at its full size (craftpage.js SPRITE) and cut down to this (craftrig.js shrinkLook).
 */
export const LIVE_LONG = 56;

/**
 * How many pixels long a colored home stands in the nature preserve (craftpreserve.js), its long
 * side: bigger than an animal (LIVE_LONG), so the animal fits its doorway.
 */
export const HOME_LONG = 96;
