// The shipwreck off the reef in the Florida Keys: what lies in it, and who has found what. Pure rules,
// no DOM, so it can be tested.
//
// The first dive of a day brings up one find; ten in all, never the same one twice. It is saved on the
// day (entry.wreck, as entry.chest is), and the collection on the Hemingway House's porch is worked out
// from those days. Which find it is, is fixed for the kid and day, so every device brings up the same.
// (Taylor, 2026-12-24: "Yes that sounds fun!")

import { rng } from './treasure.js';

/** Where the wreck lies on the map (its middle), and the hole in its side the buddy dives into. */
export const WRECK = { x: 378, y: 808, hole: { x: 366, y: 816 } };

/**
 * The finds, in the order they stand on the porch. Facts checked 2026-12-24: the Atocha (sunk 1622,
 * found 1985, 16 years; emeralds from Colombia; chains), history.com; hand-cut coins and the 50-foot
 * chain, American Numismatic Association (blog.money.org); astrolabe, ion.org/museum; bell every half
 * hour, amnautical.com; olive jars, National Museum of Bermuda; anchors, en.wikipedia Wrecking (shipwreck).
 */
export const WRECK_FINDS = [
  { id: 'coin', name: 'A silver coin', shout: 'Silver!', text: 'A Spanish silver coin. Each one was cut from a bar of silver and hammered by hand, so no two are alike.' },
  { id: 'bell', name: "The ship's bell", shout: 'Ding ding!', text: "The ship's bell. Sailors rang it every half hour, so everybody on board knew the time." },
  { id: 'jar', name: 'An olive jar', shout: 'Any olives left?', text: 'An olive jar. Spanish ships carried olives and wine in them. This one is empty. We checked.' },
  { id: 'duck', name: 'A rubber duck', shout: 'Quack?', text: 'A rubber duck. It is not 400 years old. Nobody knows how it got into the captain\'s cabin.' },
  { id: 'chain', name: 'A gold chain', shout: 'So shiny!', text: 'A gold chain. A real one from the wreck of the Atocha was 50 feet long. That is longer than a school bus!' },
  { id: 'emerald', name: 'An emerald', shout: 'It GLOWS!', text: 'An emerald. The Atocha sank near the Keys in a hurricane in 1622, with emeralds from Colombia on board.' },
  { id: 'bottle', name: 'A message in a bottle', shout: 'There is a note!', text: 'A message in a bottle. It says: "Dear finder, the ship is sinking. Please send snacks."' },
  { id: 'astrolabe', name: 'An astrolabe', shout: 'What IS it?', text: 'An astrolabe. Sailors held it up to measure how high the sun was, and that told them how far north or south they were.' },
  { id: 'anchor', name: 'A small anchor', shout: 'So HEAVY!', text: 'An anchor. The wreckers of Key West used big ones to pull ships off the reef: drop the anchor, then haul on the rope.' },
  { id: 'crown', name: 'A golden crown', shout: 'I am KING!', text: 'A golden crown! Treasure hunters looked for the Atocha for 16 years before they found her in 1985. Their captain was a chicken farmer once!' },
];
export const wreckFind = (id) => WRECK_FINDS.find((f) => f.id === id) || null;

/** The ids a kid has brought up, oldest first, each once. */
export function wreckFound(log, kidId) {
  const ids = Object.keys(log || {}).sort().map((day) => log[day]?.[kidId]?.wreck?.id).filter((id) => wreckFind(id));
  return [...new Set(ids)];
}

/** What a dive on this day would bring up: an id, or null when today's is up already or all are found. */
export function nextWreckFind(log, kidId, day) {
  if (log?.[day]?.[kidId]?.wreck) return null;
  const found = wreckFound(log, kidId);
  const left = WRECK_FINDS.filter((f) => !found.includes(f.id));
  if (!left.length) return null;
  // the crown is the last of all
  const pool = left.length > 1 ? left.filter((f) => f.id !== 'crown') : left;
  return pool[Math.floor(rng(`${kidId}|${day}|wreck`)() * pool.length)].id;
}

/** What the porch says: [{ id, text }], an id for the page's picture (null on the first). */
export function porchPages(found) {
  const n = found.length; const all = WRECK_FINDS.length;
  if (!n) return [{ id: null, text: 'There is lots of room on this porch. An old shipwreck lies on the reef, with a flag still on its mast. Dive there and see what you find!' }];
  const first = n >= all ? `All ${all} treasures from the wreck! Even the octopus is impressed.`
    : `Treasures from the wreck: ${n} of ${all}. There is one to find on every day you dive.`;
  return [{ id: null, text: first }, ...WRECK_FINDS.filter((f) => found.includes(f.id)).map((f) => ({ id: f.id, text: f.text }))];
}
