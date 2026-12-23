// Workshop materials and coloring pages from chores (Taylor, 2026-12-21: "Can we give kids the
// materials at random after they complete chores instead of during games?", "They would still need
// to be normalized in probability by number of chores per day", and the coloring pages too, "since
// the toddler cares about those but doesn't play other normal games"). Pure rules, no DOM.
//
// How it works:
// - Each day holds a set number of finds: DAY_FINDS, or STARTER_DAY_FINDS in a kid's starter week
//   while their starter bag lasts (craftmats.js). They are hidden among that day's chores (the
//   quest chores, not the bonus exercise) in an order shuffled by the kid and the day (dayPlan), so
//   doing every chore finds them all and doing half finds about half, whether a kid has 4 chores
//   or 12. A day with fewer chores than finds puts more than one in a chore.
// - A chore gives its finds once it is done: at once when a kid ticks it, when a parent approves
//   it for one a parent checks (a chore waiting for a parent finds nothing yet). Chores approved
//   late still find, up to LOOK_BACK days back, like the parents' approvals list.
// - A find is the starter bag's in the starter week, and after it until the bag is empty (but a
//   Prism stays a Prism). Otherwise a Prism one time in twenty (twice that on the Rainbow map),
//   the material of the kid's map a third of the time (MAP_SHARE), else Clay, Stone or Wood,
//   mostly Clay (EVERYDAY), which the recipes need most.
// - About one chore day in two or three (PAGE_SHARE) also hides a coloring page in one of its
//   chores: an animal page the kid doesn't have yet, picked at random (ALBUM_PAGES). A home still
//   comes once one of its animals is on the rack (craftrack.js rackPages), and a photo on the
//   train still puts its animal's page on the rack at once.
// - For a kid who does not play the little games every second one is an ocean page (REEF_PAGES), harder to color;
//   none while REEF_WAIT ocean pages of theirs are not alive yet, so nobody who would rather not color
//   them is given more.
// - A kid who plays the little games (littlerules.js) gets the pages only: no workbench for them.
//
// What a chore found is kept on the kid, one entry per chore: kid.craft.chore[`${day}|${taskId}`] =
// { m: [materials], s: [materials from the starter bag], pg: page id }, empty parts left out. The
// rolls are seeded by the kid, the day and the chore, so every device works out the same finds;
// the entry is one field in the cloud (store.js DEEP), so a second device claiming the same chore
// writes the same field rather than adding again, and a chore gives its finds only once, even if
// it is unticked and ticked again. The jars count these entries (craftmats.js jar), and the
// starter bag counts the s parts (bagLeft). A chore a parent sends back keeps what it found.
// A found page is also written where the rack keeps found pages (kid.craft.pages[id].f).
//
// Chores done before CHORE_FINDS_FROM find nothing (they were played for in games then).

import { questTasks, tasksForDay, addDays } from './logic.js';
import { rng } from './treasure.js';
import { playsLittle } from './littlerules.js';
import { mapMaterial, matById, PRISM_SHARE, PRISM_MAP, starterDay, bagTotal, bagPick } from './craftmats.js';

/** Finds a day holds, hidden among its chores. */
export const DAY_FINDS = 2;
/** Finds a day holds in the starter week (while the bag lasts): a bag of 25 in about a week. */
export const STARTER_DAY_FINDS = 4;
/** Of the finds not from the bag, the share that is the kid's map's own material (when it has one now). */
export const MAP_SHARE = 1 / 3;
/** The everyday materials' weights: Clay, which every recipe needs most, more than the others. */
export const EVERYDAY = { clay: 3, stone: 1, wood: 1 };
/** The share of chore days that hide a coloring page: about one in two or three. */
export const PAGE_SHARE = 0.4;
/** How many days back a chore approved late still finds (pendingApprovals looks as far). */
export const LOOK_BACK = 14;
/** The first day chores find things (the day this came in, in the family's time). */
export const CHORE_FINDS_FROM = '2026-12-20';

/**
 * The animal pages that can hide in chores: [pageId, the photo train animal that also unlocks it].
 * craftpages.js is too big to load at the start, so its animal pages with find: { album } are
 * listed here too (chorefinds.test.js checks the two lists agree).
 */
export const ALBUM_PAGES = [
  ['oak-cottontail', 'meadow-cottontail'],
  ['oak-chipmunk', 'meadow-chipmunk'],
  ['oak-squirrel', 'meadow-squirrel'],
  ['oak-robin', 'meadow-robin'],
  ['oak-heron', 'meadow-heron'],
  ['oak-raccoon', 'meadow-raccoon'],
  ['oak-deer', 'meadow-deer'],
  ['oak-bear', 'meadow-bear'],
  ['oak-monarch', 'meadow-monarch'],
];

/** The ocean pages an older kid starts with (find: 'older'), and those that hide in chores (find: 'chores'); the test checks them too. */
export const REEF_START = ['reef-turtle', 'reef-octopus'];
export const REEF_PAGES = ['reef-lionfish', 'reef-seahorse', 'reef-jelly', 'reef-manta', 'reef-hermit', 'reef-mandarin', 'reef-whale'];
/** With this many ocean pages not alive yet, the chores hide no more of them. */
export const REEF_WAIT = 2;

/** The key of a chore's entry in kid.craft.chore. */
export const choreKey = (day, taskId) => `${day}|${taskId}`;

/** The order a day's chores are dealt their finds in: shuffled by the kid and the day, the same on every device. */
function dealOrder(kidId, day, ids) {
  return ids.map((id) => [id, rng(`${kidId}|${day}|${id}|deal`)()])
    .sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))
    .map(([id]) => id);
}

/**
 * How a day's finds are hidden among its chores: { finds: { taskId: n }, page: taskId or null }.
 * The `total` finds go one each to the chores first in the deal order (more than one each when
 * there are fewer chores than finds); the page, on a page day, goes in one chore at random.
 */
export function dayPlan(kidId, day, taskIds, total) {
  const order = dealOrder(kidId, day, [...new Set(taskIds)]);
  const k = order.length;
  const finds = {};
  if (!k) return { finds, page: null };
  order.forEach((id, r) => {
    const n = Math.floor(total / k) + (r < total % k ? 1 : 0);
    if (n > 0) finds[id] = n;
  });
  const roll = rng(`${kidId}|${day}|page`);
  const page = roll() < PAGE_SHARE ? order[Math.floor(roll() * k) % k] : null;
  return { finds, page };
}

/** A find not from the bag: a Prism now and then, the map's own material a third of the time, else Clay, Stone or Wood. */
export function rollMaterial(map, rnd = Math.random) {
  if (rnd() < PRISM_SHARE * (map === PRISM_MAP ? 2 : 1)) return 'prism';
  const own = mapMaterial(map);
  if (own && rnd() < MAP_SHARE) return own;
  const all = Object.entries(EVERYDAY);
  let x = rnd() * all.reduce((n, [, w]) => n + w, 0);
  for (const [id, w] of all) if ((x -= w) < 0) return id;
  return all[0][0];
}

/** Whether a page is on a kid's rack already: found, shared by a sibling, or its animal photographed. */
const hasPage = (kid, id, album) => Boolean(kid?.craft?.pages?.[id]?.f || kid?.craft?.shared?.[id] || (album && kid?.critterAlbum?.[album]));

/** The ocean pages that may hide in a kid's chores now: those they lack, none while REEF_WAIT they have are not alive yet. */
function reefLack(kid) {
  if (playsLittle(kid)) return [];
  const has = (id) => REEF_START.includes(id) || hasPage(kid, id);
  const waiting = [...REEF_START, ...REEF_PAGES].filter((id) => has(id) && !(Number(kid?.craft?.pages?.[id]?.a) > 0));
  return waiting.length >= REEF_WAIT ? [] : REEF_PAGES.filter((id) => !has(id));
}

/**
 * The page a day's chores hide for a kid: one of the animal pages they don't have, at random; an
 * ocean one every second time (always, once they have the others). null when there is none to give.
 */
export function pickPage(kid, day) {
  const lack = ALBUM_PAGES.filter(([id, album]) => !hasPage(kid, id, album)).map(([id]) => id); const reef = reefLack(kid);
  if (!lack.length && !reef.length) return null;
  const from = reef.length && (!lack.length || rng(`${kid?.id}|${day}|which-zone`)() < 0.5) ? reef : lack;
  return from[Math.floor(rng(`${kid?.id}|${day}|which-page`)() * from.length) % from.length];
}

/**
 * Claims what a kid's done chores hold, for every day from LOOK_BACK days ago to today, each chore
 * once (see the top). map: the kid's map now; mats: false for a kid who gets pages only.
 * Returns what was claimed now: { mats: [material ids], pages: [page ids] } (both empty when
 * nothing changed, so nothing needs saving).
 */
export function claimChoreFinds(state, kid, today, { map = null, mats = true } = {}) {
  const out = { mats: [], pages: [] };
  if (!kid?.id || !today) return out;
  for (let i = LOOK_BACK; i >= 0; i -= 1) {
    const day = addDays(today, -i);
    if (day < CHORE_FINDS_FROM) continue;
    const entry = state?.log?.[day]?.[kid.id];
    if (!entry?.tasks) continue;
    const ids = questTasks(tasksForDay(state, kid, day, today)).map((t) => t.id);
    const fresh = ids.filter((id) => entry.tasks[id]?.status === 'done' && !kid.craft?.chore?.[choreKey(day, id)]);
    if (!fresh.length) continue;
    const plan = dayPlan(kid.id, day, ids, starterDay(kid, day) > 0 && bagTotal(kid) > 0 ? STARTER_DAY_FINDS : DAY_FINDS);
    for (const id of fresh) {
      const n = mats ? plan.finds[id] || 0 : 0;
      const pg = plan.page === id ? pickPage(kid, day) : null;
      if (!n && !pg) continue;
      kid.craft ||= {};
      kid.craft.chore ||= {};
      // the entry goes in first, so the bag's count sees each draw as it is made
      const e = {};
      kid.craft.chore[choreKey(day, id)] = e;
      const rnd = rng(`${kid.id}|${day}|${id}|find`);
      for (let j = 0; j < n; j += 1) {
        // the starter week: every find from the bag; after it, a find still comes from the bag
        // until it is empty, but a Prism stays a Prism
        const week = starterDay(kid, day) > 0 && bagTotal(kid) > 0;
        let found = week ? null : rollMaterial(map, rnd);
        if (bagTotal(kid) > 0 && found !== 'prism') {
          found = bagPick(kid, rnd);
          (e.s ||= []).push(found);
        } else {
          (e.m ||= []).push(found);
        }
        out.mats.push(found);
      }
      if (pg) {
        e.pg = pg;
        kid.craft.pages ||= {};
        kid.craft.pages[pg] = { p: 0, ...(kid.craft.pages[pg] || {}), f: day };
        out.pages.push(pg);
      }
    }
  }
  return out;
}

/** What the find card says after a chore: { title, line }. Two of a kind say "2 Clay". */
export function choreFindWords(ids, matName = (id) => matById(id)?.name || id) {
  const n = new Map();
  for (const id of ids) n.set(id, (n.get(id) || 0) + 1);
  const names = [...n].map(([id, k]) => (k > 1 ? `${k} ${matName(id)}` : matName(id)));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] || '';
  return {
    title: `${n.has('prism') ? 'A rare find! ' : ''}Your chores found ${list}!`,
    line: n.size > 1 ? 'They go in your jars at the Craft House workbench.' : `It goes in your ${matName(ids[0])} jar at the Craft House workbench.`,
  };
}
