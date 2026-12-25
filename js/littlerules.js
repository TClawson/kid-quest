// Little games for the littlest (Little Bakery and Animal Puzzles, little.js): the rules, no DOM.
//
// A parent turns on "Little games" for a kid (kid.littleGames, behind the parent PIN). From that
// day on, every chore the kid finishes also drops a star in their star jar, on top of the
// chore's normal coins. One star opens one visit: three cookies for three animals, or three
// puzzles. The jar holds at most JAR_MAX stars and keeps them until they're used.
//
// Stars are worked out from the days, not stored: earned = chores done since the switch went
// on, and kid.little.spent counts the stars used. So a star syncs like everything else, and a
// chore that's undone takes its star back out of the jar.
//
// kid.little: { since: dateKey, spent, stickers: { [critterId]: { gold, hearts } }, puzzles, visits,
//   rounds: { bakery: [round], puzzle: [round] } }   (the last ROUNDS_KEPT of each, oldest first)
// A round: { day, ok } where ok is a matched wish (bakery) or a clean puzzle, plus left: true when
// she held the house button to leave in the middle, and pieces for a puzzle.
//
// Every animal the kid meets (baked for or puzzled) goes in the sticker book: six per map, new
// ones first. Meeting one again fills a heart on its sticker (up to three), and about one animal
// in ten comes glowing and leaves a gold sticker.

import { questTasks, tasksForDay, isVacation } from './logic.js';

export const JAR_MAX = 10;
export const VISIT_ROUNDS = 3;
export const GOLD_CHANCE = 0.1;
export const MAX_HEARTS = 3;
// about one round in five, an animal from a sibling's map visits instead (with its own page in the book)
export const VISITOR_CHANCE = 0.2;
// the last rounds of each game kept to see how she's doing (the levels plan: 8 of the last 10)
export const ROUNDS_KEPT = 20;

// Each map's six animals (the photo train's art, critters.js), how they come into the bakery,
// and its own cutter, frosting and sprinkles. voice: the little call each one makes.
// enter: hop | slide | drop | swim | float | rise | stroll | beam
export const LITTLE_MAPS = {
  'bg-meadow': {
    animals: ['meadow-cottontail', 'meadow-raccoon', 'meadow-chipmunk', 'meadow-cardinal', 'meadow-deer', 'meadow-frog'],
    voices: ['squeak', 'chitter', 'squeak', 'tweet', 'grunt', 'ribbit'],
    enter: 'hop', cutter: 'flower', frost: '#7ac74f', sprinkle: ['#ff6b9d', '#ffd43b', '#ffffff'], bits: 'flower',
    wall: ['#f3d9b1', '#e8c899'],
  },
  'bg-fjord': {
    animals: ['fjord-otter', 'fjord-puffin', 'fjord-bear', 'fjord-moose', 'fjord-seal', 'fjord-goat'],
    voices: ['whistle', 'tweet', 'grunt', 'grunt', 'blub', 'baa'],
    enter: 'slide', cutter: 'fish', frost: '#ffffff', sprinkle: ['#ffffff', '#bfe3ff'], bits: 'snow',
    wall: ['#d6e6f2', '#c3d8ea'],
  },
  'bg-west': {
    animals: ['west-jackrabbit', 'west-roadrunner', 'west-bison', 'west-coyote', 'west-owl', 'west-bighorn'],
    voices: ['squeak', 'tweet', 'grunt', 'whistle', 'tweet', 'baa'],
    enter: 'stroll', cutter: 'cactus', frost: '#46905a', sprinkle: ['#ff8ad8', '#ffd43b', '#f8c088'], bits: 'dots',
    wall: ['#f6d2a8', '#ecbf8e'],
  },
  'bg-zion': {
    animals: ['zion-lamb', 'zion-turkey', 'zion-muledeer', 'zion-tortoise', 'zion-treefrog', 'zion-grayfox'],
    voices: ['baa', 'chitter', 'grunt', 'grunt', 'ribbit', 'squeak'],
    enter: 'hop', cutter: 'dino', frost: '#d8734e', sprinkle: ['#fff4d8', '#8dcf5a', '#5ad1e0'], bits: 'leaf',
    wall: ['#f6e2cc', '#ecc8ac'],
  },
  'bg-keys': {
    animals: ['keys-deer', 'keys-pelican', 'keys-cat', 'keys-rooster', 'keys-manatee', 'keys-iguana'],
    voices: ['squeak', 'grunt', 'squeak', 'tweet', 'blub', 'chitter'],
    enter: 'stroll', cutter: 'shell', frost: '#c8f060', sprinkle: ['#ffffff', '#ff8ab0', '#ffd43b'], bits: 'flower',
    wall: ['#c8eee2', '#b2e0d4'],
  },
  'bg-pirate': {
    animals: ['pirate-bananaquit', 'pirate-monkey', 'pirate-curlytail', 'pirate-booby', 'pirate-hawksbill', 'pirate-coqui'],
    voices: ['tweet', 'chitter', 'squeak', 'grunt', 'blub', 'whistle'],
    enter: 'stroll', cutter: 'ship', frost: '#d8403a', sprinkle: ['#ffd43b', '#fff6dc', '#2a2440'], bits: 'dots',
    wall: ['#ecd2a6', '#dfc094'],
  },
  'bg-rainforest': {
    animals: ['jungle-monkey', 'jungle-toucan', 'jungle-sloth', 'jungle-treefrog', 'jungle-macaw', 'jungle-dartfrog'],
    voices: ['chitter', 'tweet', 'grunt', 'ribbit', 'tweet', 'ribbit'],
    enter: 'drop', cutter: 'leaf', frost: '#ffb347', sprinkle: ['#3f9f3a', '#8fdc5a'], bits: 'leaf',
    wall: ['#e9dcae', '#dccb92'],
  },
  'bg-ocean': {
    animals: ['ocean-octopus', 'ocean-turtle', 'ocean-clownfish', 'ocean-lobster', 'ocean-jelly', 'ocean-parrotfish'],
    voices: ['blub', 'blub', 'blub', 'click', 'blub', 'blub'],
    enter: 'swim', cutter: 'shell', frost: '#5ad1c9', sprinkle: ['#ffffff', '#bfefff'], bits: 'bubble',
    wall: ['#5ab4e0', '#4aa4d4'],
  },
  'bg-rainbow': {
    animals: ['rainbow-bunny', 'rainbow-sheep', 'rainbow-tiger', 'rainbow-parrot', 'rainbow-snail', 'rainbow-ladybug'],
    voices: ['squeak', 'baa', 'grunt', 'tweet', 'squeak', 'chitter'],
    enter: 'float', cutter: 'cloud', frost: 'rainbow', sprinkle: ['#ffd43b', '#ff8ad8', '#74c0fc'], bits: 'star',
    wall: ['#fbe3f6', '#f3d0ee'],
  },
  'bg-castle': {
    animals: ['castle-squirrel', 'castle-hedgehog', 'castle-swan', 'castle-peacock', 'castle-badger', 'castle-deer'],
    voices: ['chitter', 'squeak', 'whistle', 'tweet', 'grunt', 'grunt'],
    enter: 'hop', cutter: 'crown', frost: '#b197fc', sprinkle: ['#ffd43b', '#ffffff'], bits: 'star',
    wall: ['#d8d2c4', '#c9c1b0'],
  },
  'bg-volcano': {
    animals: ['volcano-tortoise', 'volcano-penguin', 'volcano-crab', 'volcano-sealion', 'volcano-iguana', 'volcano-booby'],
    voices: ['grunt', 'squeak', 'click', 'baa', 'chitter', 'tweet'],
    enter: 'rise', cutter: 'drop', frost: '#ff6b3d', sprinkle: ['#ffd43b', '#ff922b', '#ff3d3d'], bits: 'dots',
    wall: ['#e6c4a8', '#d9b292'],
  },
  'bg-sunset': {
    animals: ['sunset-dolphin', 'sunset-pelican', 'sunset-crab', 'sunset-hatchling', 'sunset-spoonbill', 'sunset-iguana'],
    voices: ['whistle', 'grunt', 'click', 'squeak', 'tweet', 'chitter'],
    enter: 'stroll', cutter: 'sun', frost: '#ffa94d', sprinkle: ['#ff6b9d', '#ffd43b'], bits: 'dots',
    wall: ['#ffd8b8', '#ffc9a0'],
  },
  'bg-galaxy': {
    animals: ['galaxy-roo', 'galaxy-bear', 'galaxy-armadillo', 'galaxy-gecko', 'galaxy-comet', 'galaxy-jelly'],
    voices: ['squeak', 'grunt', 'chitter', 'chitter', 'tweet', 'blub'],
    enter: 'beam', cutter: 'moon', frost: '#9775fa', sprinkle: ['#ffffff', '#ffd43b', '#74c0fc'], bits: 'star',
    wall: ['#cbbdf0', '#bba9ea'],
  },
  'bg-space': {
    animals: ['space-bunny', 'space-crab', 'space-goat', 'space-moth', 'space-owl', 'space-fox'],
    voices: ['squeak', 'click', 'baa', 'chitter', 'tweet', 'squeak'],
    enter: 'float', cutter: 'moon', frost: '#ced4da', sprinkle: ['#ffffff', '#ffd43b'], bits: 'star',
    wall: ['#b9c3d6', '#a9b4ca'],
  },
};
export const littleMap = (theme) => LITTLE_MAPS[theme] || LITTLE_MAPS['bg-meadow'];

/** A fresh kid.little for the day the switch goes on. */
export function newLittle(since) {
  return { since, spent: 0, stickers: {}, puzzles: 0, visits: 0 };
}

/** Whether a kid plays the little games. */
export const playsLittle = (kid) => Boolean(kid?.littleGames && kid.little?.since);

/** Chores finished (done, not waiting for a parent) on the days since the switch went on, today too. */
export function starsEarned(state, kid, today) {
  const since = kid?.little?.since;
  if (!since) return 0;
  let n = 0;
  for (const [key, day] of Object.entries(state.log || {})) {
    if (key < since || key > today) continue;
    const entry = day?.[kid.id];
    if (!entry?.tasks) continue;
    const ids = new Set(questTasks(tasksForDay(state, kid, key, today)).map((t) => t.id));
    for (const [id, t] of Object.entries(entry.tasks)) if (t?.status === 'done' && ids.has(id)) n += 1;
  }
  return n;
}

/** The stars in the jar now. */
export function jarStars(state, kid, today) {
  if (!playsLittle(kid)) return 0;
  return Math.max(0, Math.min(JAR_MAX, starsEarned(state, kid, today) - (kid.little.spent || 0)));
}

/** On a family vacation day (logic.js isVacation) the little games are free: no star, no limit. */
export const littleFreeOn = (state, day) => isVacation(state, day);

/**
 * Takes one star out of the jar for a visit (on a vacation day none: the visit is free). Stars past a full jar are let go first, so a full
 * jar that's used goes down to nine (not back up to all the extra stars). Returns false when empty.
 */
export function spendStar(state, kid, today) {
  if (!playsLittle(kid)) return false;
  const L = kid.little;
  if (littleFreeOn(state, today)) { L.visits = (L.visits || 0) + 1; return true; }
  const earned = starsEarned(state, kid, today);
  L.spent = Math.max(L.spent || 0, earned - JAR_MAX);
  if (earned - L.spent <= 0) return false;
  L.spent += 1;
  L.visits = (L.visits || 0) + 1;
  return true;
}

/** The next animal for a round on this map: one the kid hasn't met yet when there is one. */
export function nextAnimal(kid, theme, rnd = Math.random) {
  const list = littleMap(theme).animals;
  const met = kid?.little?.stickers || {};
  const fresh = list.filter((a) => !met[a]);
  const from = fresh.length ? fresh : list;
  return from[Math.floor(rnd() * from.length) % from.length];
}

/** The map of an animal, or null. */
export function mapOf(id) {
  for (const [theme, m] of Object.entries(LITTLE_MAPS)) if (m.animals.includes(id)) return theme;
  return null;
}

/**
 * The animal for the next round and the map it comes from: usually one of the kid's own map's,
 * now and then (VISITOR_CHANCE) one from a sibling's map in `visitors` (map ids). New ones first.
 */
export function roundAnimal(kid, theme, visitors = [], rnd = Math.random) {
  const away = visitors.filter((t) => t !== theme && LITTLE_MAPS[t]);
  const from = away.length && rnd() < VISITOR_CHANCE ? away[Math.floor(rnd() * away.length) % away.length] : theme;
  return { id: nextAnimal(kid, from, rnd), theme: from };
}

/** A clean puzzle: few wrong drops (one per three pieces) and at most one piece placed after its spot glowed. */
export const cleanPuzzle = ({ pieces, wrong = 0, helped = 0 }) => wrong <= Math.floor(pieces / 3) && helped <= 1;

/** Keeps how a round went (the last ROUNDS_KEPT of each game). */
export function recordRound(kid, kind, round) {
  const L = kid.little || (kid.little = newLittle(null));
  L.rounds = L.rounds || {};
  const list = [...(L.rounds[kind] || []), round];
  L.rounds[kind] = list.slice(-ROUNDS_KEPT);
  return L.rounds[kind];
}

/** How the last `n` rounds of a game went: { played, ok, left, days } (for the parent's view). */
export function roundStats(kid, kind, n = 10) {
  const list = (kid?.little?.rounds?.[kind] || []).slice(-n);
  return {
    played: list.length,
    ok: list.filter((r) => r.ok).length,
    left: list.filter((r) => r.left).length,
    days: new Set(list.map((r) => r.day)).size,
  };
}

/** Puts an animal in the sticker book (or fills a heart on its sticker). Returns the sticker. */
export function earnSticker(kid, id, gold = false) {
  const L = kid.little || (kid.little = newLittle(null));
  L.stickers = L.stickers || {};
  const had = L.stickers[id];
  const s = had ? { ...had } : { gold: false, hearts: 0 };
  s.gold = Boolean(s.gold || gold);
  if (had) s.hearts = Math.min(MAX_HEARTS, (s.hearts || 0) + 1);
  L.stickers[id] = s;
  return s;
}

/** How many pieces the next puzzle has, [cols, rows]: 2, then 4, then 6 as the kid finishes more. */
export function puzzleSize(done = 0) {
  return done < 3 ? [2, 1] : done < 8 ? [2, 2] : [3, 2];
}

// ---- puzzle levels (the levels plan, https://claude.ai/artifact/33D26bhrCPBu3cisuQTxce) ----
// Level 1 is today's square pieces (2, 4, then 6). Level 2 comes in three small steps:
//   2a  real jigsaw shapes, 6 pieces, the full picture faint underneath
//   2b  the same, with only a grey outline of the animal underneath
//   2c  9 pieces (3 x 3), outline underneath
// kid.little.pstage is where she is ('1' when unset); kid.little.pHold (a parent's) keeps her there.
// Each puzzle round is recorded with its stage; a "familiar" round (one step easier, never shown
// as going down) and the shadow-match rounds don't count toward moving up.
export const PUZZLE_STAGES = ['1', '2a', '2b', '2c'];
export const STAGE_NAMES = { 1: 'Level 1: square pieces', '2a': 'Level 2a: jigsaw shapes', '2b': 'Level 2b: jigsaw, outline only', '2c': 'Level 2c: 9 jigsaw pieces' };
export const SHADOW_CHANCE = 1 / 3; // a shadow-match round now and then from Level 2 on
export const DEMO_ROUNDS = 3; // the buddy's hand shows a new kind of round its first three times

export const puzzleStage = (kid) => (PUZZLE_STAGES.includes(kid?.little?.pstage) ? kid.little.pstage : '1');
const stageOf = (r) => r.stage || '1';
// rounds that count toward moving up at a stage: played there, not familiar, not a shadow match
const counted = (list, stage) => list.filter((r) => stageOf(r) === stage && !r.familiar && !r.shadow);

/** The pieces of a stage: { cols, rows, jigsaw, ghost: 'full' | 'outline' }. Level 1 grows with puzzles done. */
export function stageLayout(stage, done = 0) {
  if (stage === '2a') return { cols: 3, rows: 2, jigsaw: true, ghost: 'full' };
  if (stage === '2b') return { cols: 3, rows: 2, jigsaw: true, ghost: 'outline' };
  if (stage === '2c') return { cols: 3, rows: 3, jigsaw: true, ghost: 'outline' };
  const [cols, rows] = puzzleSize(done);
  return { cols, rows, jigsaw: false, ghost: 'full' };
}

/**
 * Whether she's ready for the next stage. Level 1 to 2a: on six pieces, at least 12 rounds at
 * Level 1 over 3 or more days, and 8 of the last 10 clean. Each step of Level 2: 4 clean rounds.
 */
export function readyToMoveUp(kid) {
  const L = kid?.little || {};
  const stage = puzzleStage(kid);
  if (L.pHold || stage === '2c') return false;
  const list = counted(L.rounds?.puzzle || [], stage);
  if (stage === '1') {
    if ((L.puzzles || 0) < 8 || list.length < 12) return false;
    if (new Set(list.map((r) => r.day)).size < 3) return false;
    return list.slice(-10).filter((r) => r.ok).length >= 8;
  }
  return list.filter((r) => r.ok).length >= 4;
}

/** After a puzzle round: moves her up a step when she's ready. Returns the new stage, or null. */
export function advancePuzzle(kid) {
  if (!readyToMoveUp(kid)) return null;
  const next = PUZZLE_STAGES[PUZZLE_STAGES.indexOf(puzzleStage(kid)) + 1];
  kid.little.pstage = next;
  kid.little.pNew = next; // the hub has a little party, then clears it
  return next;
}

/**
 * The next puzzle round: { stage, familiar, shadow, demo, ...stageLayout }.
 * round: which round of the visit (0, 1, 2). roll: a random number for the shadow match.
 * - Familiar (one step easier) when the last round was left in the middle, or the last two at
 *   this stage weren't clean, and as the last round of a visit while she's new to Level 2
 *   (her first six rounds there).
 * - From Level 2 on, about one round in three is a shadow match (once the jigsaw is known).
 * - demo: the buddy's hand shows how, the first DEMO_ROUNDS jigsaw or shadow rounds.
 */
export function nextPuzzle(kid, round = 0, roll = Math.random()) {
  const L = kid?.little || {};
  const stage = puzzleStage(kid);
  const all = L.rounds?.puzzle || [];
  const plain = (st, extra = {}) => ({ stage: st, familiar: false, shadow: false, demo: false, ...stageLayout(st, L.puzzles || 0), ...extra });
  if (stage === '1') return plain('1');
  const easier = PUZZLE_STAGES[PUZZLE_STAGES.indexOf(stage) - 1];
  const real = all.filter((r) => !r.shadow);
  const last = real[real.length - 1];
  const lastTwo = real.slice(-2);
  const struggling = last && !last.familiar && (last.left || (lastTwo.length === 2 && lastTwo.every((r) => !r.ok && !r.familiar && stageOf(r) === stage)));
  const newToTwo = all.filter((r) => stageOf(r).startsWith('2') && !r.familiar && !r.shadow).length < 6;
  if (struggling || (newToTwo && round === 2)) return plain(easier === '1' ? '1' : easier, { familiar: true, ...(easier === '1' ? { ...stageLayout('1', 8) } : {}) });
  const jigsaws = all.filter((r) => stageOf(r).startsWith('2') && !r.shadow && !r.familiar).length;
  if (jigsaws >= DEMO_ROUNDS && roll < SHADOW_CHANCE) {
    return { stage, familiar: false, shadow: true, demo: all.filter((r) => r.shadow).length < DEMO_ROUNDS };
  }
  return plain(stage, { demo: jigsaws < DEMO_ROUNDS && stage === '2a' });
}

/** A parent sets her puzzle stage (up or down), and whether she stays there. */
export function setPuzzleStage(kid, stage, hold) {
  const L = kid.little || (kid.little = newLittle(null));
  if (PUZZLE_STAGES.includes(stage)) L.pstage = stage;
  if (hold) L.pHold = true; else delete L.pHold;
  delete L.pNew;
}

// ---- guest maps ----
// A parent can pick up to GUEST_MAX maps (Places backgrounds) a little-games kid may visit without
// owning them (kid.guestMaps). They go on and off like her own maps, but never count as hers: when
// "Little games" goes off (or a parent takes a guest map away) she's back on a map of her own, and
// when she's older she earns them the usual way.
export const GUEST_MAX = 2;

/** The guest maps a kid may visit now (only while they play the little games). */
export const guestMaps = (kid) => (playsLittle(kid) ? (kid.guestMaps || []).slice(0, GUEST_MAX) : []);
export const isGuestMap = (kid, id) => guestMaps(kid).includes(id);

/** A parent adds or takes away a guest map. Returns false when there are already GUEST_MAX. */
export function toggleGuestMap(kid, id) {
  const list = kid.guestMaps || [];
  if (list.includes(id)) kid.guestMaps = list.filter((m) => m !== id);
  else if (list.length >= GUEST_MAX) return false;
  else kid.guestMaps = [...list, id];
  if (!kid.guestMaps.length) delete kid.guestMaps;
  return true;
}

/**
 * When a kid is on a map that's neither theirs (`own`: the maps they unlocked) nor a guest map
 * any more, they go back to the map of their own they were on before (kid.homeMap), or the meadow.
 * Returns true when it moved them.
 */
export function leaveGuestMap(kid, own) {
  const outfit = kid.buddy?.outfit;
  const on = outfit?.background;
  if (!on || own.includes(on) || isGuestMap(kid, on)) return false;
  if (!(kid.guestMaps || []).includes(on) && !kid.homeMap) return false; // not a guest map at all
  outfit.background = own.includes(kid.homeMap) ? kid.homeMap : 'bg-meadow';
  return true;
}

/** The voice (a little call) of an animal. */
export function voiceOf(id) {
  for (const m of Object.values(LITTLE_MAPS)) {
    const i = m.animals.indexOf(id);
    if (i >= 0) return m.voices[i];
  }
  return 'squeak';
}
