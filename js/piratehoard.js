// The daily treasure hunt of Buccaneer Bay: where today's chest lies, what is in it, who buried a joke
// where, and what the parrot knows. Pure rules, no DOM, so it can be tested.
//
// One chest a day under one of twelve patches; the parchment in the square gives a riddle for the place.
// A kid has four digs a day. After the first wrong one the parrot calls warmer or colder, after the
// third it lands on the right patch, so nobody goes home without the chest. A chest on the first dig is
// a clean dig. Fourteen loots, the captain's hat always last; after that the chest holds doubloons.
// When the chest is up, the buddy buries a joke for the brothers and sisters: tomorrow one of them may
// dig it up.
//
// Saved: the day's own entry (entry.loot: { tries, id, clean, at }, as entry.chest and entry.wreck are)
// and on the kid, whose document the other kids' devices read (kid.pirate: { bury: { day, patch, gag },
// by: { <kidId>: how many of that kid's jokes got this one }, gags: [collected] }).
// Everything random is fixed for the kid and day, so every device tells the same story.

import { rng } from './treasure.js';

export const DIGS = 4;

/** The twelve patches: where the sand is loose, where the buddy stands to dig, and the riddle for each. */
export const PATCHES = [
  { id: 'bakery', x: 28, y: 134, riddle: 'I smell biscuits baking. Dig by the wall that is warm.' },
  { id: 'home', x: 300, y: 142, riddle: 'Your roof was a boat once. Dig by your own front door.' },
  { id: 'garden', x: 402, y: 176, riddle: 'Carrots grow down. Treasure hides down too. Dig by the garden.' },
  { id: 'post', x: 268, y: 208, riddle: 'Silly pirate! Look down. It is right under this note.' },
  { id: 'bridge', x: 126, y: 252, riddle: 'The bridge wobbles. Dig at the town end, before you get dizzy.' },
  { id: 'barrels', x: 252, y: 230, riddle: 'One barrel, two barrels, three barrels, four. Dig in the sand beside them.' },
  { id: 'wheel', x: 58, y: 240, riddle: 'A ship lost her wheel. It stands on the beach now. Dig beside it.' },
  { id: 'pot', x: 262, y: 586, riddle: 'The stew is always too hot. Dig near the pot, and do not taste it.' },
  { id: 'anchors', x: 322, y: 742, riddle: 'Ships do not sleep here. Their anchors do. Dig by the biggest one.' },
  { id: 'chin', x: 306, y: 640, riddle: 'This rock has two eyes and never blinks. Dig under its chin.' },
  { id: 'hall', x: 44, y: 584, riddle: 'Fiddles play and boots go stomp. Dig beside the hall with the song on its sign.' },
  { id: 'hammock', x: 238, y: 804, riddle: 'Two palms hold a bed that swings. Dig beside the sleepy pirate.' },
];
export const patchOf = (id) => PATCHES.find((p) => p.id === id) || null;

/**
 * The loot, in the order it is piled up; the captain's hat is always last. Facts checked 2026-12-25:
 * doubloon, en.wikipedia.org/wiki/Doubloon; ship's biscuit, .../Hardtack; flags, rmg.co.uk "Pirate flags
 * decoded"; hammock (a Taino word), .../Hammock; Treasure Island, 1883; Blackbeard's ship (aground 1718,
 * found November 1996), .../Queen_Anne's_Revenge; captains voted for, .../Governance_in_18th-century_piracy.
 */
export const LOOT = [
  { id: 'doubloon', name: 'A gold doubloon', shout: 'GOLD!', text: 'A doubloon. It is a Spanish gold coin. Its name comes from the Spanish word for "double".' },
  { id: 'spyglass', name: 'A spyglass', shout: 'I see you!', text: 'A spyglass. Look in the small end and things look near. Look in the big end and your feet look very far away.' },
  { id: 'biscuit', name: "A ship's biscuit", shout: 'Ow, my tooth!', text: "A ship's biscuit. It was baked so hard that it kept for months. Sailors tapped it on the table first, to knock the bugs out." },
  { id: 'compass', name: 'A compass', shout: 'Which way?', text: 'A compass. This one does not point north. It points to the bakery.' },
  { id: 'flag', name: 'A black flag', shout: 'Arrr!', text: 'A pirate flag. A black flag told a ship to give up. A red flag meant the pirates would show no mercy. Most ships gave up.' },
  { id: 'hook', name: 'A shiny hook', shout: 'Hook hand!', text: 'A hook. Good for carrying shopping bags. Bad for picking your nose.' },
  { id: 'hammock', name: 'A hammock', shout: 'Nap time!', text: 'A hammock. The Taino people of the Caribbean slept in them first. Sailors copied them, and slept in them for hundreds of years.' },
  { id: 'leg', name: 'A wooden leg', shout: 'Whose is it?', text: 'A wooden leg. We looked closer. It is a leg from a table. The table is still cross.' },
  { id: 'map', name: 'A treasure map', shout: 'X marks it!', text: 'A map with an X. Real pirates hardly ever buried gold. The book Treasure Island made the X famous in 1883.' },
  { id: 'socks', name: "The captain's socks", shout: 'PEE-YEW!', text: "The captain's socks. Not washed since the ship set sail. Even the parrot fainted." },
  { id: 'beard', name: 'A black beard', shout: 'It tickles!', text: "A fake black beard. The real Blackbeard's ship lay under the sea for almost 300 years. Divers found it in 1996." },
  { id: 'tooth', name: 'A gold tooth', shout: 'Say cheese!', text: 'A gold tooth. Somebody is smiling with a gap today. Please do not put it in your mouth.' },
  { id: 'patch', name: 'An eye patch', shout: 'Where did you go?', text: 'An eye patch. Bony Tony wore it. He has no eyes at all. He just liked the look.' },
  { id: 'hat', name: "The captain's hat", shout: 'I am CAPTAIN!', text: "The captain's hat! A pirate crew picked its own captain with a vote. This crew votes for you." },
];
export const lootOf = (id) => LOOT.find((l) => l.id === id) || null;

/** What comes up from a wrong patch, and what a kid can bury: the buddy's words for each. */
export const GAGS = [
  { id: 'crab', name: 'a crab with a hat', say: 'That is MY shovel!' },
  { id: 'boot', name: 'an old boot', say: 'A boot. And... a foot?!' },
  { id: 'mole', name: 'a cross mole', say: 'Sorry, sir!' },
  { id: 'thumb', name: 'a thumbs down', say: 'How rude!' },
  { id: 'spring', name: 'a tin that says GOLD', say: 'WAAAH!' },
  { id: 'sign', name: 'a NOPE sign', say: 'Very funny.' },
  { id: 'water', name: 'a jet of water', say: 'Glub glub!' },
  { id: 'chest', name: 'a chest in a chest', say: 'It is a pea.' },
  { id: 'pants', name: "Bony Tony's underpants", say: 'EWWW!' },
  { id: 'hole', name: 'a very deep hole', say: 'Whoaaa!' },
];
export const gagOf = (id) => GAGS.find((g) => g.id === id) || null;
const STARTERS = ['boot', 'sign', 'water']; // everybody has these to bury from the first day

export const RANKS = [[0, 'Deckhand'], [4, 'Mate'], [9, 'First Mate'], [14, 'Captain']];
export const rankOf = (n) => RANKS.filter(([k]) => n >= k).pop()[1];

const TONY = { id: 'tony', name: 'Bony Tony' };
const lootDays = (log, kidId) => Object.keys(log || {}).sort().filter((d) => log[d]?.[kidId]?.loot?.at);

/** The loot a kid has, oldest first, each once. */
export const lootFound = (log, kidId) => [...new Set(lootDays(log, kidId).map((d) => log[d][kidId].loot.id).filter(lootOf))];
/** Chests dug up in all, today's too. */
export const chestCount = (log, kidId) => lootDays(log, kidId).length;
/** Clean digs in a row: [now, the best ever]. A day without a hunt doesn't break the row. */
export function cleanRow(log, kidId) {
  let now = 0; let best = 0;
  for (const d of lootDays(log, kidId)) { now = log[d][kidId].loot.clean ? now + 1 : 0; best = Math.max(best, now); }
  return [now, best];
}

/** The patch today's chest is under: never yesterday's. */
export function chestPatch(kidId, day) {
  const at = (d) => Math.floor(rng(`${kidId}|${d}|chest-patch`)() * PATCHES.length);
  const y = new Date(`${day}T12:00:00Z`); y.setUTCDate(y.getUTCDate() - 1);
  const was = at(y.toISOString().slice(0, 10)); const i = at(day);
  return PATCHES[i === was ? (i + 5) % PATCHES.length : i].id;
}
/** What today's chest holds: a loot's id, or 'gold' once the kid has all fourteen. */
export function chestLoot(log, kidId, day) {
  const t = log?.[day]?.[kidId]?.loot; if (t?.at) return t.id;
  const found = lootFound(log, kidId); const left = LOOT.filter((l) => !found.includes(l.id));
  if (!left.length) return 'gold';
  const pool = left.length > 1 ? left.filter((l) => l.id !== 'hat') : left;
  return pool[Math.floor(rng(`${kidId}|${day}|loot`)() * pool.length)].id;
}

const dayNumber = (d) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86400000);
/**
 * The jokes lying in this kid's sand today: { <patch>: { gag, from: { id, name } } }. Each brother's
 * and sister's last one counts if it was buried on one of the three days before (not today: they wait
 * for tomorrow); with none of those Bony Tony buries one himself. Never on the chest.
 */
export function jokesToday(kidId, day, others = []) {
  const chest = chestPatch(kidId, day); const out = {};
  for (const k of others) {
    const b = k.id !== kidId && k.pirate?.bury; if (!b || !gagOf(b.gag) || !patchOf(b.patch)) continue;
    const ago = dayNumber(day) - dayNumber(b.day); if (!(ago >= 1 && ago <= 3)) continue;
    let i = PATCHES.findIndex((p) => p.id === b.patch); while (PATCHES[i].id === chest || out[PATCHES[i].id]) i = (i + 1) % PATCHES.length;
    out[PATCHES[i].id] = { gag: b.gag, from: { id: k.id, name: k.name } };
  }
  if (!Object.keys(out).length) {
    const r = rng(`${kidId}|${day}|tony`); const free = PATCHES.filter((p) => p.id !== chest);
    out[free[Math.floor(r() * free.length)].id] = { gag: r() < 0.5 ? 'pants' : GAGS[Math.floor(r() * GAGS.length)].id, from: TONY };
  }
  return out;
}
/** What comes up at a wrong patch today: { gag, from } (from: null when nobody buried it). */
export function gagAt(kidId, day, patch, others = []) {
  const joke = jokesToday(kidId, day, others)[patch]; if (joke) return joke;
  // the others are dealt out so that a day's digs never bring the same one twice
  const r = rng(`${kidId}|${day}|gags`); const deck = GAGS.map((g) => [r(), g.id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id);
  return { gag: deck[PATCHES.findIndex((p) => p.id === patch) % deck.length], from: null };
}

/** How today's hunt stands. */
export function huntToday(log, kidId, day) {
  const t = log?.[day]?.[kidId]?.loot; const tries = t?.tries || []; const done = Boolean(t?.at); const wrong = tries.length - (done ? 1 : 0);
  return { tries, done, clean: Boolean(t?.clean), id: t?.id || null, left: Math.max(0, DIGS - tries.length), help: !done && wrong >= 1, shown: !done && wrong >= DIGS - 1 };
}
/** 'warmer' or 'colder' than the dig before, or 'hot' right beside it. */
export function parrotSays(chest, patch, before) {
  const C = patchOf(chest); const far = (id) => { const p = patchOf(id); return Math.hypot(p.x - C.x, (p.y - C.y) * 0.8); };
  if (far(patch) < 75) return 'hot';
  return before && far(patch) >= far(before) ? 'colder' : before ? 'warmer' : far(patch) < 190 ? 'warm' : 'cold';
}

/** A dig at a patch: changes the day's entry (and the kid, for a joke) and says what came up; null when it can't be dug. */
export function dig(entry, kid, day, patch, { log, others = [], at = 1 } = {}) {
  const now = huntToday(log, kid.id, day); if (!patchOf(patch) || now.tries.includes(patch) || !now.left) return null;
  const chest = chestPatch(kid.id, day); if (now.shown && patch !== chest) return null;
  const loot = entry.loot || (entry.loot = { tries: [] }); const before = loot.tries.at(-1); const id = chestLoot(log, kid.id, day);
  if (patch === chest) { Object.assign(loot, { tries: [...loot.tries, patch], id, clean: loot.tries.length === 0, at }); return { chest: true, id, clean: loot.clean }; }
  const g = gagAt(kid.id, day, patch, others); const P = kid.pirate || (kid.pirate = {});
  loot.tries = [...loot.tries, patch];
  if (!(P.gags || []).includes(g.gag)) P.gags = [...(P.gags || []), g.gag];
  if (g.from && g.from.id !== TONY.id) P.by = { ...(P.by || {}), [g.from.id]: (P.by?.[g.from.id] || 0) + 1 };
  return { ...g, says: loot.at || loot.tries.length >= DIGS - 1 ? null : parrotSays(chest, patch, before) };
}

/** The gags a kid can bury. */
export const buryable = (kid) => GAGS.map((g) => g.id).filter((id) => STARTERS.includes(id) || kid?.pirate?.gags?.includes(id));
/** Has the kid's joke for tomorrow still to be buried? (once the chest is up) */
export const canBury = (log, kid, day) => huntToday(log, kid.id, day).done && kid.pirate?.bury?.day !== day;
/** Buries a joke. */
export function bury(kid, day, patch, gag) {
  if (!patchOf(patch) || !buryable(kid).includes(gag)) return false;
  kid.pirate = { ...(kid.pirate || {}), bury: { day, patch, gag } }; return true;
}
/** The score of the jokes: how many this kid got the others with, and how often it was got. */
export function jokeScore(kid, others = []) {
  const sum = (o) => Object.values(o || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  return { got: others.filter((k) => k.id !== kid.id).reduce((n, k) => n + (Number(k.pirate?.by?.[kid.id]) || 0), 0), gotMe: sum(kid.pirate?.by) };
}

/** What the parchment in the square says today, page by page. */
export function postPages(log, kid, day, others = []) {
  const h = huntToday(log, kid.id, day); const n = lootFound(log, kid.id).length; const chests = chestCount(log, kid.id); const [row, best] = cleanRow(log, kid.id);
  const pages = [];
  if (h.done) pages.push(`Today's chest is up! A new one is buried every night.${canBury(log, kid, day) ? ' Now tap a patch of loose sand to bury a joke for somebody.' : ''}`);
  else {
    pages.push(patchOf(chestPatch(kid.id, day)).riddle);
    if (!chests) pages.push('A chest is buried here every day. The riddle says where. Tap a patch of loose sand to dig! You get four digs, and the parrot helps if you miss.');
  }
  pages.push(n >= LOOT.length ? `Captain, day ${chests - LOOT.length + 1}. All ${LOOT.length} treasures are in Skull Rock.` : `You are a ${rankOf(n)}. Treasures: ${n} of ${LOOT.length}. They are piled up in the mouth of Skull Rock.`);
  if (best) pages.push(`Chests on the very first dig: ${row} in a row. Your best is ${best}.`);
  const j = jokeScore(kid, others); if (j.got || j.gotMe) pages.push(`Buried jokes! You got them: ${j.got}. They got you: ${j.gotMe}.`);
  return pages;
}
/** What the heap in Skull Rock tells: [{ id, text }]. */
export function heapPages(found) {
  const n = found.length; const all = LOOT.length;
  if (!n) return [{ id: null, text: 'An empty cave. It looks like a very good place for treasure. Read the parchment in the square!' }];
  return [{ id: null, text: n >= all ? `All ${all} treasures! The skull is so proud that it would smile, if it were not smiling already.` : `Your treasure heap: ${n} of ${all}.` }, ...LOOT.filter((l) => found.includes(l.id)).map((l) => ({ id: l.id, text: l.text }))];
}
