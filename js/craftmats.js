// The workshop's materials (Craft House plan in words, agreed 2026-12-17): what a kid finds, kept
// in jars at the Craft House workbench and used up at the bench. Pure rules, no DOM: what each
// material is, which map gives which, the jars and the starter bag.
//
// Finds come from chores (chorefinds.js, Taylor 2026-12-21 UTC): each day hides a set number among
// its chores. Until then they came from games (a one in three roll at the end of a game that
// counted); games find nothing now. A Prism is about one find in twenty (PRISM_SHARE), twice as
// often on the Rainbow map.
//
// Only the squads with print files can be made (Taylor, 2026-12-20: "We will add the other squads in
// (and the material on their corresponding maps) over time"): the Star Rangers and the Ember Clan
// first, the Tide Watch and its Sea Glass on 2026-12-23, the Wild Runners (Vine) and the Castle Guard
// (Iron) on 2026-12-24: all nine are here. A material marked later has no squad yet, and its maps
// give everyday materials until that squad arrives.
//
// The jars (synced, kid.craft): got[id] counts every material that ever went into a jar, used[id]
// every one that left it; both only grow, so two devices adding at once both count (store.js sends
// them as increments). Chores' finds are kept apart, one entry per chore (kid.craft.chore, see
// chorefinds.js), so two devices claiming one chore count it once. A jar holds got + the chores'
// finds - used.
//
// The starter week (the plan's "Starter week", Taylor 2026-12-17): at the first visit to the bench
// a kid picks a starter squad (kid.craft.starter { sq, d }). For STARTER_DAYS from that day the
// chores hold more finds (chorefinds.js STARTER_DAY_FINDS), all drawn from a bag holding exactly
// that squad's five troopers (STARTER_BAGS, the recipes' sums; craftrecipes.test.js checks them),
// the first trooper's five first, so the bench's tutorial recipe comes together on the first day.
// After the week, finds go back to the normal number but still come from the bag until it is
// empty. What was drawn: the chores' entries' s parts, and kid.craft.sbag[id] for draws made by
// games before chores found them, 2026-12-20 (synced as increments, like the jars).
//
// Other finds: a silver or gold treasure chest adds a map material (chestMaterial), finishing a
// treasure map adds a Prism, and an earned chore week lets the kid pick a map material at the
// bench (claimWeek, kid.craft.week[monday] = the one picked).

/**
 * The nine materials, in shelf order. kind: 'everyday', 'map' (maps: where it is found) or 'rare'.
 * later: its squad isn't here yet, so nothing gives it.
 */
export const MATERIALS = [
  { id: 'wood', name: 'Wood', kind: 'everyday', what: 'a stack of planks' },
  { id: 'stone', name: 'Stone', kind: 'everyday', what: 'a grey block' },
  { id: 'clay', name: 'Clay', kind: 'everyday', what: 'a soft orange lump' },
  { id: 'iron', name: 'Iron', kind: 'map', maps: ['bg-castle', 'bg-west', 'bg-zion', 'bg-pirate'], what: 'a dark bar with rivets' },
  { id: 'ember', name: 'Ember', kind: 'map', maps: ['bg-volcano', 'bg-sunset'], what: 'a black rock with glowing cracks' },
  { id: 'seaglass', name: 'Sea Glass', kind: 'map', maps: ['bg-ocean', 'bg-fjord', 'bg-keys'], what: 'a smooth blue-green shard' },
  { id: 'starmetal', name: 'Star Metal', kind: 'map', maps: ['bg-space', 'bg-galaxy'], what: 'a silver hexagon' },
  { id: 'vine', name: 'Vine', kind: 'map', maps: ['bg-meadow', 'bg-rainforest'], what: 'a coil of green vine' },
  { id: 'prism', name: 'Prism', kind: 'rare', what: 'a small rainbow crystal' },
];

const BY_ID = new Map(MATERIALS.map((m) => [m.id, m]));
/** A material by id, or undefined. */
export const matById = (id) => BY_ID.get(id);
/** The materials a kid can find now (not later), in shelf order. */
export const openMaterials = () => MATERIALS.filter((m) => !m.later);
/** A material's pixel icon's name (iconart.js). */
export const matIcon = (id) => `mat-${id}`;

/** Of the finds, the share that is a Prism (twice this on the Rainbow map). */
export const PRISM_SHARE = 1 / 20;
/** The map where Prisms turn up twice as often. */
export const PRISM_MAP = 'bg-rainbow';

/** The map's own material that can be found now, or null (a map whose squad comes later). */
export function mapMaterial(map) {
  const m = MATERIALS.find((x) => x.kind === 'map' && !x.later && x.maps.includes(map));
  return m ? m.id : null;
}

// ---------- the jars ----------

const count = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);

/** The materials a chore's entry holds (kid.craft.chore, chorefinds.js), bag draws (s) included. */
const entryMats = (e) => [...(Array.isArray(e?.m) ? e.m : []), ...(Array.isArray(e?.s) ? e.s : [])];
/** How many of a material the kid's chores have found (from: 's' for only the starter bag's draws). */
function choreCount(kid, id, from = null) {
  let n = 0;
  for (const e of Object.values(kid?.craft?.chore || {})) {
    for (const m of from === 's' ? (Array.isArray(e?.s) ? e.s : []) : entryMats(e)) if (m === id) n += 1;
  }
  return n;
}

/** How many of a material a kid has in their jar. */
export const jar = (kid, id) => Math.max(0, count(kid?.craft?.got?.[id]) + choreCount(kid, id) - count(kid?.craft?.used?.[id]));

/** A kid's jars: { id: count } for every material, in shelf order. */
export function jars(kid) {
  return Object.fromEntries(MATERIALS.map((m) => [m.id, jar(kid, m.id)]));
}

/** How many materials a kid has in all their jars. */
export const jarTotal = (kid) => MATERIALS.reduce((n, m) => n + jar(kid, m.id), 0);

/** Puts n of a material in a kid's jar. Returns the new count. */
export function addMaterial(kid, id, n = 1) {
  if (!matById(id) || !(n > 0)) return jar(kid, id);
  kid.craft ||= {};
  kid.craft.got ||= {};
  kid.craft.got[id] = count(kid.craft.got[id]) + Math.floor(n);
  return jar(kid, id);
}

/** Takes n out of a kid's jar (a swap, a print): at most what the jar holds. Returns what is left. */
export function useMaterial(kid, id, n = 1) {
  const take = Math.min(Math.floor(n), jar(kid, id));
  if (!matById(id) || !(take > 0)) return jar(kid, id);
  kid.craft ||= {};
  kid.craft.used ||= {};
  kid.craft.used[id] = count(kid.craft.used[id]) + take;
  return jar(kid, id);
}

// ---------- the starter week ----------

/** How long the starter week lasts, from the day the squad is picked. */
export const STARTER_DAYS = 7;
/** What each starter squad's bag holds: its five troopers' recipes added up (25 each). */
export const STARTER_BAGS = {
  rangers: { clay: 10, starmetal: 11, stone: 2, wood: 2 },
  ember: { clay: 10, ember: 11, stone: 3, wood: 1 },
  tide: { clay: 10, seaglass: 12, stone: 2, wood: 1 },
  wild: { clay: 10, vine: 11, stone: 2, wood: 2 },
  castle: { clay: 10, iron: 12, stone: 2, wood: 1 },
};
/** The first draws from a bag: the squad's first trooper (3 Clay and 2 of its map material). */
export const STARTER_FIRST = {
  rangers: ['clay', 'starmetal', 'clay', 'starmetal', 'clay'],
  ember: ['clay', 'ember', 'clay', 'ember', 'clay'],
  tide: ['clay', 'seaglass', 'clay', 'seaglass', 'clay'],
  wild: ['clay', 'vine', 'clay', 'vine', 'clay'],
  castle: ['clay', 'iron', 'clay', 'iron', 'clay'],
};

const dayPlus = (key, n) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** A kid's starter squad ({ sq, d }), or null before they pick one. */
export const starterOf = (kid) => (STARTER_BAGS[kid?.craft?.starter?.sq] && kid.craft.starter.d ? kid.craft.starter : null);

/** The kid picks their starter squad (once): the week starts today. */
export function startStarter(kid, squad, day) {
  if (starterOf(kid) || !STARTER_BAGS[squad]) return false;
  kid.craft ||= {};
  kid.craft.starter = { sq: squad, d: day };
  return true;
}

/** What is left in a kid's starter bag: { id: n } (empty before a squad is picked, and once it is used up). */
export function bagLeft(kid) {
  const st = starterOf(kid);
  if (!st) return {};
  const out = {};
  for (const [id, n] of Object.entries(STARTER_BAGS[st.sq])) {
    const left = n - count(kid.craft.sbag?.[id]) - choreCount(kid, id, 's');
    if (left > 0) out[id] = left;
  }
  return out;
}
/** How many are left in the bag. */
export const bagTotal = (kid) => Object.values(bagLeft(kid)).reduce((a, b) => a + b, 0);

/** Which day of the starter week it is (1 to STARTER_DAYS), or 0 outside it. */
export function starterDay(kid, day) {
  const st = starterOf(kid);
  if (!st || !day || day < st.d) return 0;
  for (let i = 0; i < STARTER_DAYS; i += 1) if (dayPlus(st.d, i) === day) return i + 1;
  return 0;
}

/**
 * The next material out of the bag (the caller keeps it: chorefinds.js puts it in the chore's
 * entry): the first trooper's first, then any, as many as are left. null when the bag is empty.
 */
export function bagPick(kid, rnd = Math.random) {
  const st = starterOf(kid);
  const left = bagLeft(kid);
  const total = Object.values(left).reduce((a, b) => a + b, 0);
  if (!st || !total) return null;
  const all = STARTER_BAGS[st.sq];
  const drawn = Object.keys(all).reduce((n, id) => n + (all[id] - (left[id] || 0)), 0);
  let id = STARTER_FIRST[st.sq][drawn];
  if (!left[id]) {
    let r = rnd() * total;
    id = Object.keys(left).find((k) => (r -= left[k]) < 0) || Object.keys(left).at(-1);
  }
  return id;
}

// ---------- other finds ----------

/** The map materials here now. */
export const mapMaterials = () => openMaterials().filter((m) => m.kind === 'map').map((m) => m.id);

/** A silver or gold chest's material: the map's own if it has one, else one of the others. */
export function chestMaterial(tier, map, rnd = Math.random) {
  if (tier !== 'silver' && tier !== 'gold') return null;
  const own = mapMaterial(map);
  if (own) return own;
  const all = mapMaterials();
  return all[Math.floor(rnd() * all.length) % all.length] || null;
}

/** A chore week's pick: one map material, once per week (monday: the week's Monday). */
export function claimWeek(kid, monday, id) {
  if (!monday || kid?.craft?.week?.[monday] || !mapMaterials().includes(id)) return false;
  kid.craft ||= {};
  kid.craft.week ||= {};
  kid.craft.week[monday] = id;
  addMaterial(kid, id);
  return true;
}
/** Whether a kid has picked their material for a chore week. */
export const claimedWeek = (kid, monday) => Boolean(kid?.craft?.week?.[monday]);

// ---------- gifts between brothers and sisters ----------
//
// A kid can give one material a day to a brother or sister (the plan's decision 3, A): it leaves
// their jar (kid.craft.gave { d, to, m } marks the day's gift) and lands in the sibling's
// (craft.got, an increment) with a note (craft.gifts[<key>] = { from, m, d }).

/** Whether a kid can still give a material today. */
export const canGive = (kid, day) => kid?.craft?.gave?.d !== day;

/** A kid gives one of a material to a sibling (to: their id). True when it left the jar. */
export function giveOut(kid, id, to, day) {
  if (!canGive(kid, day) || !to || !matById(id) || jar(kid, id) < 1) return false;
  useMaterial(kid, id, 1);
  kid.craft.gave = { d: day, to, m: id };
  return true;
}

/** What a gift writes on the sibling (their gifts[key]). */
export const giftEntry = (from, id, day) => ({ from, m: id, d: day });

/** A sibling on this device gets a gift: one in the jar and its note. */
export function receiveGift(kid, id, key, entry) {
  if (!matById(id) || kid?.craft?.gifts?.[key]) return false;
  addMaterial(kid, id, 1);
  kid.craft.gifts ||= {};
  kid.craft.gifts[key] = entry;
  return true;
}

/** The gifts a kid got in the last few days, newest first: [{ key, from, m, d }]. */
export function recentGifts(kid, day, days = 3) {
  const from = dayPlus(day, -(days - 1));
  return Object.entries(kid?.craft?.gifts || {})
    .map(([key, g]) => ({ key, ...g }))
    .filter((g) => matById(g.m) && g.d >= from && g.d <= day)
    .sort((a, b) => String(b.d).localeCompare(String(a.d)) || b.key.localeCompare(a.key));
}

/** A swap gives this many of one kind for one of another (the plan's 3-for-1). */
export const SWAP_GIVE = 3;

/** What a swap can get for `give`: any material here now except the one given and a Prism. */
export const swapTargets = (give) => openMaterials().filter((m) => m.id !== give && m.id !== 'prism').map((m) => m.id);
