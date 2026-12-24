// The walkable village: a different way to see today's chores. Each chore is a quest
// from a villager, who has a little picture of the chore floating over their head.
// Tap the ground and the buddy walks there; tap a villager and the buddy walks over
// and the villager says what they need. Morning quests are on the kid's side of the
// water; after-school quests are across the bridge, so crossing means school's out.
// Arrows on the edges point to villagers off screen who still have a quest.
//
// Every map has its own village (villagemaps.js says where things stand, villageprops.js
// draws them). The village is drawn in village pixels (1 canvas pixel each) and shown at
// 3 screen pixels per village pixel on a tablet (2 on a phone), so it lines up with the
// buddies' pixels. app.js decides what a tap on a quest does (the same as tapping the
// chore anywhere else).

import { drawVillager, VILLAGER_KINDS, villagerGrid, headRows, bowlCanvas, BOWL_THEMES, painter } from './villageart.js';
import { paintVillage } from './villageprops.js';
import { domeB, domeKind } from './villageplot.js';
import { SHIELDS } from './gardenart.js';
import { villageLayout, BEYOND } from './villagemaps.js';
import { MAP_THEMES } from './maparts.js';
import { startMapLife } from './maplife.js';
import { startAmbient } from './ambient.js';
import { liveSmoke, lostCanvas, keptCanvas, keepShown } from './pixelkit.js';
import { mountBloom, bloomHint } from './villagebloom.js';
import { OAK, startOak } from './oakart.js';
import { WRECK, startWreck } from './wreckart.js';
import { GALLEON, startGalleon } from './galleonart.js';
import { CAVE, startCave } from './caveart.js';
import { GATE, startGate } from './gateart.js';
import { STONE, startStone } from './stoneart.js';
import { KAPOK, startKapok } from './kapokart.js';
import { GOLDPOT, startGoldpot } from './goldpotart.js';
import { STARWHALE, startStarwhale } from './starwhaleart.js';
import { LIGHTHOUSE, startLighthouse } from './lighthouseart.js';
import { ARCH, startArch } from './archart.js';
import { GIANT, startGiant } from './giantart.js';
import { musicSign } from './musicart.js';
import { cookieIcon } from './little.js';
import { seasonNow, tintLand, seasonArt, mountWeather } from './seasonlife.js';
import { mountLinger, lingerFor } from './linger.js';
import { isNewSeason, seasonLine } from './seasonhints.js';
import { readMs } from './logic.js';
import { nightProbe, folkSprite, nightPixels, nightSpec } from './nightfx.js';
import { dressLand } from './xmasvillage.js';
import { icon } from './iconart.js';
import { behind } from './behind.js';

// landmarks drawn for their village (one village pixel per art pixel), and how each one comes alive
// seasons: its picture follows the map's seasons (seasonlife.js seasonArt); the lighthouse paints its own, and under the sea and in space there are none to show
const LANDMARK_ART = { oak: { size: OAK, start: startOak, seasons: true }, wreck: { size: WRECK, start: startWreck, seasons: true }, galleon: { size: GALLEON, start: startGalleon }, cave: { size: CAVE, start: startCave }, gate: { size: GATE, start: startGate, seasons: true }, stone: { size: STONE, start: startStone, seasons: true }, kapok: { size: KAPOK, start: startKapok, seasons: true }, goldpot: { size: GOLDPOT, start: startGoldpot, seasons: true }, starwhale: { size: STARWHALE, start: startStarwhale }, lighthouse: { size: LIGHTHOUSE, start: startLighthouse }, arch: { size: ARCH, start: startArch, seasons: true }, giant: { size: GIANT, start: startGiant, seasons: true } };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- villagers ----------

const NAMES = { bunny: 'Clover', beaver: 'Bucky', owl: 'Hoot', frog: 'Fiddle', sheep: 'Wooly', hedgehog: 'Hazel', raccoon: 'Rory', mouse: 'Pip', badger: 'Barty', coach: 'Coach Dash' };
const SPECIES_NAMES = { bunny: 'the Bunny', beaver: 'the Beaver', owl: 'the Owl', frog: 'the Frog', sheep: 'the Sheep', hedgehog: 'the Hedgehog', raccoon: 'the Raccoon', mouse: 'the Mouse', badger: 'the Badger', coach: 'the Dog' };
// who gives which chore, when the chore's name fits (beavers know about teeth)
const LIKES = [
  ['beaver', /teeth|tooth|brush|floss/i],
  ['owl', /bed|sleep|pajama|pyjama/i],
  ['raccoon', /floor|toy|tidy|pick up|room/i],
  ['frog', /piano|music|practice|violin|guitar|sing/i],
  ['sheep', /laundry|clothes|fold|wash/i],
  ['hedgehog', /vacuum|dust|sweep|deep clean|mop/i],
  ['mouse', /read|book|homework|study|math/i],
  ['bunny', /dish|kitchen|table|garden|plant|water|pet|feed/i],
];
const HELLO = {
  bunny: (n) => `Hop hop! Hi ${n}! Here's something only you can do:`,
  beaver: (n) => `Hey ${n}! Busy beavers get things done. Here's your quest:`,
  owl: (n) => `Hoo! ${n}, a wise buddy like you can surely do this:`,
  frog: (n) => `Ribbit! ${n}, ready to hop to it?`,
  sheep: (n) => `Baa-hello, ${n}! Could you help with this?`,
  hedgehog: (n) => `Hi ${n}! I'd do it myself, but I'm a little prickly. Could you?`,
  raccoon: (n) => `Psst, ${n}! I've got a secret mission for you:`,
  mouse: (n) => `Squeak! Oh, ${n}! A small quest for a big hero:`,
  coach: (n) => `*Tweet!* Hey ${n}! Ready to move? Bonus exercise earns 💎 gems:`,
};
const THANKS = {
  bunny: (n) => `Hoppy day! Thank you, ${n}!`,
  beaver: (n) => `Dam-tastic work, ${n}! Thank you!`,
  owl: (n) => `Hoo-ray! Very wise, ${n}. Thank you!`,
  frog: (n) => `Toad-ally awesome, ${n}! Thanks!`,
  sheep: (n) => `Thanks a ton, ${n}! I'm so happy I could baa.`,
  hedgehog: (n) => `You're the best, ${n}! Have a (gentle) hug.`,
  raccoon: (n) => `Mission complete! You're a legend, ${n}.`,
  mouse: (n) => `Squeak squeak hooray! Thanks, ${n}!`,
  coach: (n) => `*Tweet tweet!* That's how it's done, ${n}! High five!`,
};
const liked = (name) => LIKES.find(([, re]) => re.test(name))?.[0] || null;

// At most this many villagers a day: busy days give some villagers more than one quest.
const MAX_FOLK = 8;
const MAX_HALF = 6;

/** How many villagers each half of the day gets for n morning and m after-school quests. */
export function folkCaps(n, m) {
  if (n + m <= MAX_FOLK) return [Math.min(n, MAX_HALF), Math.min(m, MAX_HALF)];
  let a = Math.round((MAX_FOLK * n) / (n + m));
  a = Math.max(Math.min(n, 2), Math.min(a, n, MAX_HALF));
  const b = Math.max(Math.min(m, 2), Math.min(MAX_FOLK - a, m, MAX_HALF));
  return [a, b];
}

/** Splits one half's quests (in plan order) into at most cap villagers' quest lists. */
function groupQuests(list, cap) {
  const groups = list.map((t, i) => ({ tasks: [t], like: liked(t.name), first: i }));
  while (groups.length > cap) {
    // first, a villager who likes two of the chores gives both (teeth, then floss)
    let a = -1; let b = -1;
    for (let i = 0; i < groups.length && a < 0; i += 1) for (let j = i + 1; j < groups.length; j += 1) if (groups[i].like && groups[i].like === groups[j].like) { a = i; b = j; break; }
    // otherwise the last villager's quest goes to whoever has the fewest
    if (a < 0) {
      b = groups.length - 1;
      a = groups.slice(0, b).reduce((best, g, i) => (g.tasks.length < groups[best].tasks.length ? i : best), 0);
    }
    groups[a].tasks.push(...groups[b].tasks);
    groups.splice(b, 1);
  }
  groups.forEach((g) => g.tasks.sort((x, y) => list.indexOf(x) - list.indexOf(y)));
  return groups;
}

/**
 * Who gives each quest and where they stand. tasks: [{ id, name, period }] in plan order.
 * Returns [{ id, kind, x, y, period, tasks }]: one entry per villager, each with its quests
 * in the order they're given. The same tasks always give the same answer.
 */
export function placeVillagers(tasks, L = villageLayout('bg-meadow')) {
  const halves = ['morning', 'afternoon'].map((period) => tasks.filter((t) => (period === 'morning' ? t.period === 'morning' : t.period !== 'morning')));
  const caps = folkCaps(halves[0].length, halves[1].length);
  const groups = halves.map((list, h) => groupQuests(list, caps[h]).map((g) => ({ ...g, period: h ? 'afternoon' : 'morning' })));
  const all = [...groups[0], ...groups[1]];
  // kinds that fit a chore by name are given out first, so a later chore can't take them
  const used = new Set();
  all.forEach((g) => { if (g.like && !used.has(g.like)) { g.kind = g.like; used.add(g.like); } });
  const wanted = new Set(all.map((g) => g.like).filter(Boolean));
  all.forEach((g, i) => {
    if (g.kind) return;
    g.kind = VILLAGER_KINDS.find((k) => !used.has(k) && !wanted.has(k)) || VILLAGER_KINDS.find((k) => !used.has(k)) || VILLAGER_KINDS[i % VILLAGER_KINDS.length];
    used.add(g.kind);
  });
  const out = [];
  for (const [h, period] of ['morning', 'afternoon'].entries()) {
    const slots = L.slots[period].map((s) => ({ ...s, taken: false }));
    const at = new Map();
    // quests that belong somewhere (piano at the music hall) go there first
    groups[h].forEach((g) => { const s = slots.find((x) => !x.taken && x.likes && g.tasks.some((t) => x.likes.test(t.name))); if (s) { s.taken = true; at.set(g, s); } });
    groups[h].forEach((g) => {
      if (at.has(g)) return;
      const s = slots.find((x) => !x.taken && !x.likes) || slots.find((x) => !x.taken);
      s.taken = true;
      at.set(g, s);
    });
    groups[h].forEach((g) => out.push({ id: g.tasks[0].id, kind: g.kind, x: at.get(g).x, y: at.get(g).y, period, tasks: g.tasks }));
  }
  return out;
}

export const villagerName = (kind) => `${NAMES[kind]} ${SPECIES_NAMES[kind]}`;

/** The quest a villager is on now: the first one not done (waiting on a parent comes after the rest). */
export function activeQuest(tasks) {
  return tasks.find((t) => t.st === 'current' || t.st === 'todo') || tasks.find((t) => t.st === 'pending') || tasks[tasks.length - 1];
}

// ---------- markup ----------

/** Where each visitor stands, which way they face, and what they're doing on the green. */
export function visitorSpots(visit, L = villageLayout('bg-meadow')) {
  const out = {};
  const GREEN = L.green;
  let idle = 0;
  for (const a of visit?.areas || []) {
    const Z = GREEN[a.side];
    const y = Math.round(Z.y + Z.h / 2 + 8);
    if (a.kind === 'pond') {
      a.members.forEach((id, i) => { out[id] = i ? { x: Z.x + Z.w + 4, y, face: -1, role: 'fish' } : { x: Z.x - 4, y, face: 1, role: 'fish' }; });
    } else if (a.members.length === 1) {
      out[a.members[0]] = a.side === 'left' ? { x: Z.x + Math.round(Z.w * 0.3), y, face: 1, role: 'solo' } : { x: Z.x + Math.round(Z.w * 0.7), y, face: -1, role: 'solo' };
    } else {
      a.members.forEach((id, i) => { out[id] = i ? { x: Z.x + Z.w - 10, y, face: -1, role: 'b' } : { x: Z.x + 10, y, face: 1, role: 'a' }; });
    }
  }
  for (const v of visit?.visitors || []) {
    if (out[v.id]) continue;
    const g = GREEN.idle[idle % GREEN.idle.length];
    out[v.id] = { x: g.x + Math.floor(idle / GREEN.idle.length) * 14, y: g.y, face: idle % 2 ? -1 : 1, role: 'idle' };
    idle += 1;
  }
  return out;
}

// The visitors walk in once a day per kid on this device: the day
// they last did, per kid, kept in the browser (and in memory when there is no storage).
const ARRIVED_KEY = 'kidquest.visitorsIn';
const arrivedMem = new Map();
const readArrived = () => { try { return JSON.parse(localStorage.getItem(ARRIVED_KEY) || '{}') || {}; } catch { return {}; } };
function arrivedToday(kidId, day) {
  return arrivedMem.get(kidId) === day || readArrived()[kidId] === day;
}
function markArrived(kidId, day) {
  arrivedMem.set(kidId, day);
  try { localStorage.setItem(ARRIVED_KEY, JSON.stringify({ ...readArrived(), [kidId]: day })); } catch { /* remembered while the app is open */ }
}

/**
 * Where a visitor walks in from to reach its spot sp: just past the nearest edge of the village
 * (when that's not too far and the way in is open), else a point on a path a little way off.
 * Returns { x, y } or null when there's no way in (then the visitor is simply there).
 */
export function arrivalStart(L, grid, sp) {
  const open = (x, y) => { const [c, r] = cellOf(grid, x, y); return !grid[r * grid.cols + c]; };
  const reach = (from) => {
    const path = findPath(grid, from, sp);
    const end = path[path.length - 1];
    return end && Math.hypot(end.x - sp.x, end.y - sp.y) < 20 ? path : null;
  };
  // the edges: from outside the map, in through the border at the visitor's own row or column
  const edges = [
    { inner: { x: 28, y: sp.y }, from: { x: -12, y: sp.y }, d: sp.x },
    { inner: { x: L.W - 28, y: sp.y }, from: { x: L.W + 12, y: sp.y }, d: L.W - sp.x },
    { inner: { x: sp.x, y: 30 }, from: { x: sp.x, y: -6 }, d: sp.y },
    { inner: { x: sp.x, y: L.H - 26 }, from: { x: sp.x, y: L.H + 14 }, d: L.H - sp.y },
  ].filter((e) => e.d <= 170 && open(e.inner.x, e.inner.y)).sort((a, b) => a.d - b.d);
  for (const e of edges) if (reach(e.inner)) return e.from;
  // a path a little way off (about 100 village pixels, at least 50)
  const pts = [];
  for (const line of L.paths || []) {
    for (let i = 1; i < line.length; i += 1) {
      const [ax, ay] = line[i - 1]; const [bx, by] = line[i];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 8));
      for (let k = 0; k <= n; k += 1) {
        const x = ax + ((bx - ax) * k) / n; const y = ay + ((by - ay) * k) / n;
        const d = Math.hypot(x - sp.x, y - sp.y);
        if (d >= 50 && x > 22 && x < L.W - 22 && y > 24 && y < L.H - 20 && open(x, y)) pts.push({ x, y, d });
      }
    }
  }
  pts.sort((a, b) => Math.abs(a.d - 100) - Math.abs(b.d - 100));
  for (const q of pts.slice(0, 6)) if (reach(q)) return { x: q.x, y: q.y };
  return null;
}

/** Whether the app's pop-up is open over the screen (a property read, no layout). */
const popupOpen = () => { const m = document.getElementById('modal'); return Boolean(m && !m.hidden); };

/** A visitor's feet at `at` (village pixels), facing `face` (1 right, -1 left). */
function placeVisitor(el, at, face) {
  el.style.left = `${at.x.toFixed(1)}px`;
  el.style.top = `${at.y.toFixed(1)}px`;
  el.style.zIndex = Math.round(at.y);
  const b = el.querySelector('.v-vbuddy');
  const sc = face < 0 ? '-1 1' : '';
  if (b && b.style.scale !== sc) b.style.scale = sc;
}

/** The pond or play patch for each visitor area, in village pixels. */
export const greenAreas = (visit, L = villageLayout('bg-meadow')) => (visit?.areas || []).map((a) => ({ ...L.green[a.side], kind: a.kind, side: a.side }));

function visitorsMarkup(visit, L) {
  if (!visit?.visitors?.length) return '';
  const spots = visitorSpots(visit, L);
  const areas = (visit.areas || []).map((a) => {
    const Z = L.green[a.side];
    const solo = a.members.length === 1 ? `solo from-${a.side}` : '';
    const spot = a.members.length === 1 ? spots[a.members[0]] : null;
    const tap = a.tap ? `data-id="${esc(a.members[0])}" data-pick="${a.kind}" role="button" aria-label="Play"` : 'aria-hidden="true"';
    return a.kind === 'pond' ? '' : `<div class="v-area v-area-${a.kind} ${solo} ${a.tap ? 'tap' : ''}" style="left:${Z.x}px;top:${Z.y}px;width:${Z.w}px;height:${Z.h}px;--solo-x:${spot ? spot.x - Z.x : 0}px" ${tap}><span class="v-ball">${a.ball || ''}</span></div>`;
  }).join('');
  const people = visit.visitors.map((v, i) => {
    const sp = spots[v.id];
    // a fishing line from the rod's tip to a bobber in the pond
    let line = '';
    if (sp.role === 'fish') {
      const tip = { x: sp.x + sp.face * 11, y: sp.y - 19 }; const bob = { x: sp.x + sp.face * 22, y: sp.y - 4 };
      const len = Math.hypot(bob.x - tip.x, bob.y - tip.y); const ang = Math.atan2(bob.y - tip.y, bob.x - tip.x) * (180 / Math.PI);
      // the visitor's box starts 12 px left of and 23 px above its feet
      const ox = 12 - sp.x; const oy = 23 - sp.y;
      line = `<span class="v-line" style="left:${tip.x + ox}px;top:${tip.y + oy}px;width:${len.toFixed(1)}px;transform:rotate(${ang.toFixed(1)}deg)"></span><span class="v-bobber" style="left:${bob.x + ox}px;top:${bob.y + oy}px"></span><span class="v-catch" style="left:${12 + sp.face * 26 - 9}px"></span>`;
    }
    // one facing left is flipped with scale, not transform: the party's hop animates transform, and
    // halfway between a flip and a hop the buddy would be squashed to nothing
    return `<div class="v-visitor role-${sp.role} ${v.news || ''} ${i === 0 || v.news ? 'talking' : ''} ${sp.role === 'fish' ? 'fishing' : ''}" data-id="${esc(v.id)}" data-rod="${v.rod || 1}" style="left:${sp.x}px;top:${sp.y}px;z-index:${sp.y};--kid:${esc(v.color || '#4dabf7')}">
        <div class="v-behind"><div class="v-vbuddy" style="${sp.face < 0 ? 'scale:-1 1' : ''}">${v.html}</div></div>
        ${line}
        <div class="visitor-name">${esc(v.name)}</div>
        <div class="visitor-bubble">${esc(v.line)}${v.news === 'news' ? `<button class="cheer-btn" data-action="send-cheer" data-id="${esc(v.id)}">${icon('party-t')} Cheer</button>` : ''}</div>
      </div>`;
  }).join('');
  return `<div class="map-visitors v-visitors" data-host="${esc(visit.host)}" aria-label="Visiting buddies">${areas}${people}</div>`;
}

// The music hall's door: once the kid has a piano it opens into the music house (its sign
// shows which look it has); before that a padlock hangs on it.
let signCache = new Map();
function musicDoor(L, music) {
  const h = L.music;
  if (!h) return '';
  const tier = music.tier || 0;
  if (!signCache.has(tier) && typeof document !== 'undefined') signCache.set(tier, musicSign(document, tier));
  const sign = signCache.get(tier);
  const label = tier ? 'Go into the music house' : 'The music house (locked)';
  const art = sign ? `<span class="v-music-sign f${sign.frames}" style="width:${sign.w}px;height:${sign.h}px;background-image:url(${sign.url});background-size:${sign.w * sign.frames}px ${sign.h}px;left:${tier ? h.w / 2 + 9 : h.w / 2 - 5}px;top:${tier ? h.h - 10 : h.h - 3}px"></span>` : '';
  return `<button class="v-music ${tier ? 'open' : 'locked'}" style="left:${h.x}px;top:${h.y - 12}px;width:${h.w}px;height:${h.h + 12}px;z-index:${h.y + h.h - 1}" aria-label="${label}">${art}</button>`;
}

// The Craft House's door (crafthouse.js): there for every kid from the first day. Its sign is
// painted on the house itself (craftart.js craftSign), so the door is just the tappable house.
function craftDoor(L) {
  const h = L.craft;
  if (!h) return '';
  return `<button class="v-craft" style="left:${h.x}px;top:${h.y - 12}px;width:${h.w}px;height:${h.h + 12}px;z-index:${h.y + h.h - 1}" aria-label="Go into the Craft House"></button>`;
}

// The bakery's door (the little games, little.js), only for a kid who plays them: a cookie sign
// over the door, and how many stars are waiting in the kid's jar.
let cookieUrl = '';
function bakeryDoor(L, little) {
  const h = L.bakery;
  if (!h || !little) return '';
  if (!cookieUrl && typeof document !== 'undefined') cookieUrl = cookieIcon().toDataURL();
  const n = little.stars || 0;
  return `<button class="v-bakery" style="left:${h.x}px;top:${h.y - 12}px;width:${h.w}px;height:${h.h + 12}px;z-index:${h.y + h.h - 1}" aria-label="The little bakery${n ? ` (${n} ${n === 1 ? 'star' : 'stars'})` : ''}">
      <span class="v-bakery-sign" style="left:${h.w / 2}px;top:${h.h - 24}px">${cookieUrl ? `<img src="${cookieUrl}" alt="" style="width:18px;height:18px;image-rendering:pixelated">` : '🍪'}${n ? `<span class="v-bakery-stars">${n}</span>` : ''}</span>
    </button>`;
}

/**
 * Where the sign hangs on the garden plot (its top left corner), w wide: over the back fence, in the
 * middle, or as little to a side as it takes to cover nobody who may stand behind the garden (the
 * quest givers with their chore bubbles, on any of the map's spots and not only today's, the
 * shopkeeper, the coach, a visitor).
 */
export function plotSign(L, w) {
  const P = L.plot; const mid = Math.round(P.x + P.w / 2 - w / 2); const y = P.y - 15;
  const over = (x, [bx, by, bw, bh]) => Math.max(0, Math.min(x + w, bx + bw) - Math.max(x, bx)) * Math.max(0, Math.min(y + 18, by + bh) - Math.max(y, by));
  const folk = [...L.slots.morning, ...L.slots.afternoon, L.shop, L.coach, ...(L.green?.idle || [])].filter(Boolean);
  // on somebody is far worse than on the corner of a bubble, and that worse than a step to the side
  const cost = (x) => folk.reduce((n, s) => n + over(x, [s.x - 8, s.y - 22, 16, 22]) * 100 + over(x, [s.x - 8, s.y - 40, 16, 18]) * 10, 0) + Math.abs(x - mid);
  let best = mid;
  for (let x = Math.max(20, P.x - 14); x + w <= P.x + P.w + 24; x += 1) if (cost(x) < cost(best)) best = x;
  return { x: best, y };
}

// The kid's garden beside the house (a 'garden' prop on the land, villageplot.js): the garden is a
// button the buddy walks to and goes in at its fence, with a sign on its back edge. A drop count
// shows when plants there are waiting for water. A map without a plot keeps the sign beside
// the house that points round the back.
function gardenSign(L, garden, people = []) {
  const n = garden?.thirsty || 0;
  const label = n ? `Go to the garden (${n} ${n === 1 ? 'plant is' : 'plants are'} thirsty)` : 'Go to the garden';
  const board = `<span class="v-garden-post"></span><span class="v-garden-board">${icon('sprout-t')} Garden${n ? `<i class="v-garden-n">${icon('drop-t')}${n}</i>` : ''}</span>`;
  const w = n ? 46 : 34;
  if (L.plot) {
    const P = L.plot; const at = plotSign(L, w);
    return `<button class="v-plot" style="left:${P.x}px;top:${P.y - 6}px;width:${P.w}px;height:${P.h + P.fence + 6}px;z-index:${P.y + P.h}" aria-label="${label}"></button>
      <button class="v-garden on-plot" style="left:${at.x}px;top:${at.y}px;z-index:450" aria-label="${label}">${board}</button>`;
  }
  const h = L.home;
  // beside the house, on the side with room: not off the map and not on a villager (or their chore bubble)
  // the sign is about 34 village pixels wide (46 with a drop count) and 18 tall; a villager's chore
  // bubble reaches 38 over their feet, and it keeps a couple of pixels clear of all of it
  const base = h.y + h.h - 18;
  const spots = [];
  for (const top of [base, base - 14, base - 28, base + 6]) {
    for (const x of [h.x + h.w + 3, h.x - w - 3, h.x + h.w + 17]) {
      if (x >= 22 && x + w <= L.W - 22 && !L.inWater(x + w / 2, top + 18, 2)) spots.push({ x, top });
    }
  }
  const hits = ({ x, top }) => people.filter((p) => p.x + 12 > x && p.x - 12 < x + w && p.y + 4 > top && p.y - 40 < top + 18).length;
  // the first spot with nobody near (beside the house, low down, comes first), else the least crowded
  const pick = spots.find((sp) => !hits(sp)) || spots.sort((a, b) => hits(a) - hits(b))[0] || { x: h.x + h.w + 3, top: base };
  return `<button class="v-garden" style="left:${pick.x}px;top:${pick.top}px;z-index:450" aria-label="${label}">${board}</button>`;
}

/** The id the coach goes by among the quest givers. */
export const COACH = 'coach';

/**
 * What the signs keep clear of, as [x, y, w, h, how bad it is to sit there] in village pixels: the
 * visitors' bubbles (there only now and then), and worse, the visitors themselves (with their names)
 * and the villagers (with their chore bubbles).
 */
const signAvoid = (spots, people) => [
  ...Object.values(spots).flatMap((sp) => [[sp.x - 39, sp.y - 60, 78, 36], [sp.x - 11, sp.y - 24, 22, 34, 3]]),
  ...people.map((p) => [p.x - 10, p.y - 38, 20, 38, 3]),
];

// The signs' words are the map's (villagemaps.js labels); their pictures, the time of day and the
// arrow, are drawn as pixel icons (js/iconart.js) instead of the device's emoji.
const SIGN_ICONS = { '🌅': 'sunrise-t', '☀': 'sun-t', '⬆': 'up-t', '⬇': 'down-t', '⬅': 'left-t', '➡': 'right-t' };
const SIGN_RE = new RegExp(`(${Object.keys(SIGN_ICONS).join('|')})\\uFE0F?`, 'gu');
/** A sign's text as markup: escaped, its pictures drawn as icons. */
const signHtml = (text) => esc(text).replace(SIGN_RE, (_, e) => icon(SIGN_ICONS[e]));

/**
 * A "Morning quests" sign's spot, moved a little (sideways first, then up or down) when it would
 * sit under a visitor's speech bubble or a villager. label: [x, y, text]; returns [x, y, text].
 */
export function labelSpot(label, avoid, L, { w: width = 0, win = null } = {}) {
  const [x, y, text] = label;
  // a little wider than the sign itself, so it never touches a bubble
  const w = (width || text.length * 4 + 10) + 4;
  const hits = (cx, cy) => avoid.reduce((n, [bx, by, bw, bh, bad = 1]) => n + (cx - w / 2 < bx + bw && cx + w / 2 > bx && cy - 1 < by + bh && cy + 12 > by ? bad : 0), 0);
  // win ({ l, r }, in village pixels): where the view looks when the village opens; the sign
  // should be whole in it (on a phone the view is narrower than the village)
  const inWin = (cx, cy) => !win || (cx - w / 2 >= win.l && cx + w / 2 <= win.r && (win.t === undefined || (cy >= win.t && cy + 12 <= win.b)));
  const MOVES = [[0, 0], [-30, 0], [30, 0], [-60, 0], [60, 0], [0, -14], [0, 14], [-40, -14], [40, -14], [-40, 14], [40, 14]];
  // in a narrow window, any step along the row (and a row up or down) nearest first
  if (win) for (let dx = -120; dx <= 120; dx += 6) for (const dy of [0, -14, 14, -28, 28]) MOVES.push([dx, dy]);
  if (win) MOVES.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) * 2 - Math.abs(b[0]) - Math.abs(b[1]) * 2);
  const fits = MOVES.map(([dx, dy]) => [x + dx, y + dy]).filter(([cx]) => cx - w / 2 >= 22 && cx + w / 2 <= L.W - 22);
  // whole in the window if it can be; otherwise as before
  const pool = fits.some(([cx, cy]) => inWin(cx, cy)) ? fits.filter(([cx, cy]) => inWin(cx, cy)) : fits;
  let best = [x, y]; let least = Infinity;
  for (const [cx, cy] of pool) {
    const n = hits(cx, cy);
    if (n < least) { least = n; best = [cx, cy]; }
    if (!least) break;
  }
  return [...best, text];
}

/**
 * The village for a kid. v: {
 *   theme: the kid's Places background (which map's village),
 *   kidId, kidName, kidColor, buddy: live buddy markup,
 *   tasks: [{ id, name, icon, period, st: 'todo'|'current'|'pending'|'done', sub, verify, timer, step, plan }],
 *   chest: { html, ready, opened },
 *   shop: { open, left }: whether the buddy shop is open, and how many quests are left before it is,
 *   visit: { host, visitors: [{ id, name, color, html, line, news, rod }], areas: [{ side, kind, members, ball, tap }] },
 *   landmark: { html, name, w, h } or null: a finished treasure map's landmark,
 *   home: { left, icon, task, step, now } or null: chores still waiting inside the kid's house (bed,
 *     teeth, floor), which villagers don't give out; now: the plan's next step is one of them,
 *   music: { tier, left, need }: the music house's look (0 while it is locked), piano days still
 *     to go before it opens, and the piano days (in total, not in a row) it needs,
 *   little: { stars } or null: the bakery's door for a kid who plays the little games (little.js),
 *     and the stars in their jar,
 *   garden: { thirsty }: how many plants in the garden are waiting for water (on its sign),
 *   bloom: the family's trees and flowers (bloomData in villagebloom.js) or null,
 *   coach: { tasks: [quests, as in tasks], line } or null: the bonus exercise, given by the coach
 *     beside the play spots; line: how the kid's strong weeks are going,
 *   hud: markup laid over a corner of the village window (the Today button), or '',
 * }
 */
export function villageHtml(v) {
  const L = villageLayout(v.theme);
  const people = placeVillagers(v.tasks, L);
  // the coach gives the bonus exercise (never the day's quest, so no arrows point to him)
  if (v.coach?.tasks?.length && L.coach) people.push({ id: COACH, kind: 'coach', x: L.coach.x, y: L.coach.y, period: 'exercise', tasks: v.coach.tasks });
  const quest = (t) => ({ id: t.id, st: t.st, verify: t.verify, timer: Boolean(t.timer), icon: t.icon, task: t.name, sub: t.sub, step: t.step || 0, plan: t.plan || '' });
  // most landmarks are their treasure-map art drawn twice as big; the meadow's Great Oak (oakart.js) and the
  // sunset's ghost ship wreck (wreckart.js) are drawn for the village
  const lm = v.landmark ? { ...L.landmark, w: L.landmark.w || v.landmark.w, h: L.landmark.h || v.landmark.h } : null;
  const shop = v.shop || { open: false, left: 0 };
  const data = {
    theme: L.id, kid: v.kidId, name: v.kidName, color: v.kidColor,
    people: people.map((p) => ({ id: p.id, kind: p.kind, period: p.period, x: p.x, y: p.y, tasks: p.tasks.map(quest) })),
    planned: Boolean(v.planned), chest: { ready: v.chest.ready, opened: v.chest.opened }, shop,
    areas: greenAreas(v.visit, L), spots: visitorSpots(v.visit, L), landmark: lm,
    home: v.home || null,
    coach: v.coach ? { line: v.coach.line || '' } : null,
    music: { tier: v.music?.tier || 0, left: v.music?.left || 0, need: v.music?.need || 10 },
    // villager photo requests (photoreq.js): kind -> what they ask
    asks: v.asks || {},
    little: v.little || null,
    bloom: v.bloom || null, // the family's trees and flowers (villagebloom.js)
    today: v.today || v.bloom?.today || '', // the season follows this day (seasons.js)
  };
  const folk = people.map((p) => {
    const a = activeQuest(p.tasks);
    const st = p.tasks.every((t) => t.st === 'done') ? 'done' : a.st;
    const more = p.tasks.filter((t) => t.st === 'todo' || t.st === 'current').length;
    const badge = st === 'done' ? '<span class="v-badge">✓</span>' : st === 'pending' ? `<span class="v-badge wait">${icon('hourglass-t')}</span>` : more > 1 ? `<span class="v-badge more">×${more}</span>` : '';
    return `<button class="villager st-${st}" data-vid="${esc(p.id)}" data-kind="${p.kind}" style="left:${p.x}px;top:${p.y}px;z-index:${p.y}" aria-label="${esc(villagerName(p.kind))}: ${esc(p.tasks.map((t) => t.name).join(', '))}">
        <span class="v-bubble">${a.step && st !== 'done' && st !== 'pending' ? `<span class="v-step">${a.step}</span>` : ''}<span class="v-icon">${esc(a.icon)}</span>${badge}</span>
        <span class="v-behind"><canvas class="v-sprite" width="16" height="${villagerGrid(p.kind).length}"></canvas></span>
        <span class="v-hearts" aria-hidden="true"></span>
        ${v.asks?.[p.kind] ? `<span class="v-ask" aria-hidden="true">${icon('camera-t')}</span>` : ''}
        ${v.given?.[p.kind] ? `<span class="v-given" aria-hidden="true"><img src="${esc(v.given[p.kind])}" alt=""></span>` : ''}
      </button>`;
  }).join('');
  const keeper = L.shop ? `<button class="villager keeper st-${shop.open ? 'done' : 'todo'}" data-kind="badger" data-shop="1" style="left:${L.shop.x}px;top:${L.shop.y}px;z-index:${L.shop.y}" aria-label="${esc(villagerName('badger'))}: the shop">
        <span class="v-bubble"><span class="v-icon">${icon(shop.open ? 'shirt' : 'lock')}</span></span>
        <span class="v-behind"><canvas class="v-sprite" width="16" height="${villagerGrid('badger').length}"></canvas></span>
      </button>` : '';
  // chores waiting inside the house: a bubble over the door, like a villager's
  const home = v.home && v.home.left > 0 ? v.home : null;
  const homeBubble = home ? `<span class="v-bubble v-home-bubble" style="left:${L.home.w / 2}px">${home.step && v.planned ? `<span class="v-step">${home.step}</span>` : ''}<span class="v-icon">${esc(home.icon)}</span>${home.left > 1 ? `<span class="v-badge more">×${home.left}</span>` : ''}</span>` : '';
  const am = people.some((p) => p.period === 'morning');
  const pm = people.some((p) => p.period === 'afternoon');
  // the signs step aside from the visitors' speech bubbles and the villagers
  const avoid = signAvoid(visitorSpots(v.visit, L), people);
  const [mx, my, mt] = labelSpot(L.labels.morning, avoid, L); const [ax, ay, at] = labelSpot(L.labels.afternoon, avoid, L);
  return `
    <section class="village theme-${esc(L.id)}" data-kid="${esc(v.kidId)}" data-v="${esc(JSON.stringify(data))}">
      <div class="village-view">
        <div class="village-world" style="width:${L.W}px;height:${L.H}px">
          <canvas class="village-land" width="${L.W}" height="${L.H}" aria-hidden="true"></canvas>
          <canvas class="v-life" width="${L.W}" height="${L.H}" style="width:${L.W}px;height:${L.H}px" aria-hidden="true"></canvas>
          <div class="v-label home-label" style="left:${L.home.x + L.home.w / 2}px;top:${L.home.y + 10}px;z-index:${L.home.y + L.home.h - 3}">${esc(v.kidName)}'s house</div>
          <button class="v-home${home ? ' has-quests' : ''}${home?.now ? ' now' : ''}" style="left:${L.home.x}px;top:${L.home.y - 12}px;width:${L.home.w}px;height:${L.home.h + 12}px;z-index:${L.home.y + L.home.h - 2}" aria-label="Go into ${esc(v.kidName)}'s house${home ? ` (${home.left} to do inside)` : ''}"><span class="v-home-door" style="left:${L.home.w / 2}px">${icon('door')}</span>${homeBubble}</button>
          ${musicDoor(L, data.music)}
          ${craftDoor(L)}
          ${bakeryDoor(L, data.little)}
          ${gardenSign(L, v.garden, people)}
          ${am ? `<div class="v-label period" data-sign="morning" style="left:${mx}px;top:${my}px">${signHtml(mt)}</div>` : ''}
          ${pm ? `<div class="v-label period" data-sign="afternoon" style="left:${ax}px;top:${ay}px">${signHtml(at)}</div>` : ''}
          ${folk}${keeper}
          ${visitorsMarkup(v.visit, L)}
          ${lm ? `<button class="v-landmark${lm.art ? ` art-${lm.art}` : ''}" style="left:${lm.x}px;top:${lm.y}px;width:${lm.w}px;z-index:${lm.y + lm.h}" aria-label="${esc(v.landmark.name)}">${LANDMARK_ART[lm.art] ? `<canvas class="v-art" width="${LANDMARK_ART[lm.art].size.w}" height="${LANDMARK_ART[lm.art].size.h}" aria-hidden="true"></canvas>` : v.landmark.html}<span class="v-lm-bubble" hidden></span></button>` : ''}
          <span class="v-critter b1" aria-hidden="true"></span><span class="v-critter b2" aria-hidden="true"></span>
          <button class="v-chest ${v.chest.ready ? 'ready' : ''} ${v.chest.opened ? 'opened' : ''}" style="left:${L.chest.x}px;top:${L.chest.y}px;z-index:${L.chest.y}" aria-label="Treasure">${v.chest.html}</button>
          <div class="v-buddy" data-kid="${esc(v.kidId)}" style="z-index:500"><div class="v-behind"><div class="v-flip">${v.buddy}</div></div></div>
          <span class="v-target" hidden></span>
        </div>
        <div class="v-show"><canvas class="map-land" data-z="1" width="1" height="1"></canvas></div>
        <div class="v-arrows"></div>
        <div class="v-dialog" hidden></div>
      </div>
      ${v.hud || ''}
    </section>`;
}

// ---------- the map's moving things ----------
// The same critters as the map (maplife.js): crabs on the beach, fish and a shark under the sea,
// aliens and a rocket, the knight and the dragon, the volcano and its tiki villagers, the sloth,
// toucan, monkeys and jaguar (and the waterfall), the unicorn, and the golden saucers. They are
// drawn one art pixel to one village pixel, like everything else in the village.

function startLife(section, L, data, people, cam) {
  const life = MAP_THEMES[L.id]?.life;
  const canvas = section.querySelector('.v-life');
  if (!life || !canvas) return;
  const hints = L.life || {};
  const near = (x, y, d) => people.some((p) => Math.hypot(p.x - x, p.y - y) < d) || (L.shop && Math.hypot(L.shop.x - x, L.shop.y - y) < d);
  const onGreen = (x, y) => ['left', 'right'].some((k) => { const g = L.green[k]; return x > g.x - 10 && x < g.x + g.w + 10 && y > g.y - 10 && y < g.y + g.h + 10; });
  const lm = data.landmark;
  const onLandmark = (x, y) => lm && x > lm.x - 6 && x < lm.x + lm.w + 6 && y > lm.y - 6 && y < lm.y + lm.h + 6;
  const falls = L.falls ? riverFalls(L) : null;
  startMapLife({
    section, canvas, host: cam.host, view: cam.view, toMap: cam.toMap, buddy: cam.buddy, flee: cam.flee, act: cam.act,
    night: cam.night || null,
    pokeNear: true, // a tap must be on a critter to poke it (a tap on the ground walks the buddy)
    key: `village|${data.kid}|${L.id}`,
    aw: L.W, ah: L.H, scale: 1, z: 1, life, wall: 20, falls,
    layout: L, // the fjord's swimmers and waders read the bay, the docks and the shore from it
    season: seasonNow(data.today).season,
    progress: seasonNow(data.today).progress,
    landmark: lm || null, // the lighthouse's rock, when it is there: the swimmers keep off it
    goal: hints.goal || L.chest,
    knightPost: hints.knightPost || { x: L.W - 50, y: L.H / 2, side: 1 },
    pad: hints.pad,
    vines: hints.vines,
    tikiHomes: hints.tikiHomes,
    chimneys: hints.chimneys,
    // a straight run between two open spots must not cross water (the lava) either
    canStand: (x, y) => !L.blocked(x, y, 2) && !L.inWater(x, y, 8),
    openSpot: ({ top, bottom }) => {
      for (let tries = 0; tries < 40; tries += 1) {
        const x = 26 + Math.random() * (L.W - 70);
        const y = Math.max(28, top) + Math.random() * Math.max(1, Math.min(L.H - 40, bottom) - Math.max(28, top) - 16);
        const cx = x + 8; const cy = y + 12;
        if (L.blocked(cx, cy, 4) || L.inWater(cx, cy, 6) || near(cx, cy, 20) || onGreen(cx, cy) || onLandmark(cx, cy)) continue;
        if ([[x, y], [x + 16, y], [x, y + 14], [x + 16, y + 14]].some(([px, py]) => L.covered(px, py) || L.inWater(px, py, 2))) continue;
        return { x, y };
      }
      return null;
    },
  });
}

/** The waterfall at the head of a village river, and the way down the river from its foot. */
function riverFalls(L) {
  const f = L.falls;
  const pts = L.water[0].pts;
  // the river's line from the foot of the falls on
  const line = [];
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i];
    if (y1 < f.base) continue;
    if (y0 < f.base) { const k = (f.base - y0) / (y1 - y0); line.push([x0 + (x1 - x0) * k, f.base]); }
    line.push([x1, y1]);
  }
  return {
    ...f, dir: 1,
    along(s) {
      let left = s;
      for (let i = 1; i < line.length; i += 1) {
        const [x0, y0] = line[i - 1]; const [x1, y1] = line[i];
        const d = Math.hypot(x1 - x0, y1 - y0);
        if (left <= d) { const y = y0 + ((y1 - y0) * left) / d; return y > L.H + 10 ? null : { x: x0 + ((x1 - x0) * left) / d, y }; }
        left -= d;
      }
      return null;
    },
    under: (x, y) => L.onBridge(x, y),
  };
}

// ---------- walking ----------

const CELL = 8;
const SPEED = 100; // village pixels a second
const FRINGE = BEYOND; // village pixels of the land beyond the top edge, painted along with the village
const inRect = (x, y, [rx, ry, rw, rh], pad = 0) => x > rx - pad && x < rx + rw + pad && y > ry - pad && y < ry + rh + pad;

/**
 * Where a landmark can't be walked through: its own foot box if it has one (the Great Oak's
 * roots and trunk), otherwise the lower part of its art (the buddy can stand behind the top).
 */
export const landmarkBlock = (lm) => (lm.foot ? [lm.x + lm.foot[0], lm.y + lm.foot[1], lm.foot[2], lm.foot[3]] : [lm.x + 8, lm.y + lm.h * 0.5, lm.w - 16, lm.h * 0.45]);

/** The walking grid for a layout: 1 where the buddy can't stand. */
export function makeGrid(L, people = [], extra = []) {
  const COLS = Math.ceil(L.W / CELL); const ROWS = Math.ceil(L.H / CELL);
  const block = new Uint8Array(COLS * ROWS);
  const solid = [...L.obstacles, ...(L.walls || []), ...people.map((p) => [p.x - 7, p.y - 8, 14, 10]), [L.chest.x - 12, L.chest.y - 12, 24, 14], ...extra];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const x = c * CELL + CELL / 2; const y = r * CELL + CELL / 2;
      if (L.onBridge(x, y)) continue;
      if (L.inWater(x, y, 3) || solid.some((rc) => inRect(x, y, rc, 3))) block[r * COLS + c] = 1;
    }
  }
  block.cols = COLS; block.rows = ROWS;
  return block;
}

const cellOf = (grid, x, y) => [Math.max(0, Math.min(grid.cols - 1, Math.floor(x / CELL))), Math.max(0, Math.min(grid.rows - 1, Math.floor(y / CELL)))];

/** The open cell nearest a point (breadth first). */
function nearestOpen(grid, x, y) {
  const COLS = grid.cols; const ROWS = grid.rows;
  const [c0, r0] = cellOf(grid, x, y);
  if (!grid[r0 * COLS + c0]) return [c0, r0];
  const seen = new Set([r0 * COLS + c0]);
  let ring = [[c0, r0]];
  while (ring.length) {
    const next = [];
    let best = null; let bestD = Infinity;
    for (const [c, r] of ring) {
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc; const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || seen.has(nr * COLS + nc)) continue;
        seen.add(nr * COLS + nc);
        if (!grid[nr * COLS + nc]) {
          const d = Math.hypot(nc * CELL + 4 - x, nr * CELL + 4 - y);
          if (d < bestD) { bestD = d; best = [nc, nr]; }
        } else next.push([nc, nr]);
      }
    }
    if (best) return best;
    ring = next;
  }
  return [c0, r0];
}

/** A* over the walking grid, 8 ways, then the corners smoothed off. Returns points in village pixels ([] if there's no way). */
export function findPath(grid, from, to) {
  const COLS = grid.cols; const ROWS = grid.rows;
  const [sc, sr] = nearestOpen(grid, from.x, from.y);
  const [gc, gr] = nearestOpen(grid, to.x, to.y);
  const start = sr * COLS + sc; const goal = gr * COLS + gc;
  const g = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const open = [start];
  const inOpen = new Uint8Array(COLS * ROWS);
  g[start] = 0; inOpen[start] = 1;
  const h = (i) => { const dc = Math.abs((i % COLS) - gc); const dr = Math.abs(Math.floor(i / COLS) - gr); return Math.max(dc, dr) + 0.414 * Math.min(dc, dr); };
  const f = (i) => g[i] + h(i);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i += 1) if (f(open[i]) < f(open[bi])) bi = i;
    const cur = open.splice(bi, 1)[0];
    inOpen[cur] = 0;
    if (cur === goal) break;
    const cc = cur % COLS; const cr = Math.floor(cur / COLS);
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (!dc && !dr) continue;
        const nc = cc + dc; const nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = nr * COLS + nc;
        if (grid[ni]) continue;
        if (dc && dr && (grid[cr * COLS + nc] || grid[nr * COLS + cc])) continue; // no cutting corners
        const ng = g[cur] + (dc && dr ? 1.414 : 1);
        if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; if (!inOpen[ni]) { open.push(ni); inOpen[ni] = 1; } }
      }
    }
  }
  if (came[goal] < 0 && goal !== start) return [];
  const cells = [];
  for (let i = goal; i >= 0 && i !== start; i = came[i]) cells.push(i);
  cells.reverse();
  const pts = cells.map((i) => ({ x: (i % COLS) * CELL + CELL / 2, y: Math.floor(i / COLS) * CELL + CELL / 2 }));
  // the last step goes to the exact spot when it's open
  if (pts.length) { const [ec, er] = cellOf(grid, to.x, to.y); if (ec === gc && er === gr) pts[pts.length - 1] = { x: to.x, y: to.y }; }
  if (!pts.length && start === goal) return [{ x: to.x, y: to.y }];
  // string pulling: skip points while the straight line stays open
  const clear = (a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3);
    for (let s = 1; s < n; s += 1) { const [c, r] = cellOf(grid, a.x + ((b.x - a.x) * s) / n, a.y + ((b.y - a.y) * s) / n); if (grid[r * COLS + c]) return false; }
    return true;
  };
  const out = [];
  let a = from;
  for (let i = 0; i < pts.length; i += 1) {
    if (i === pts.length - 1 || !clear(a, pts[i + 1])) { out.push(pts[i]); a = pts[i]; }
  }
  return out;
}

/** Where the buddy stands to talk to someone at (x, y): beside them, or just in front. */
export function standSpot(grid, x, y, fromX = 0) {
  for (const [dx, dy] of (x > fromX ? [[-18, 1], [18, 1]] : [[18, 1], [-18, 1]]).concat([[0, 16], [0, -14]])) {
    const [c, r] = cellOf(grid, x + dx, y + dy);
    if (!grid[r * grid.cols + c]) return { x: x + dx, y: y + dy };
  }
  return { x, y: y + 14 };
}

// ---------- the live village ----------

// Per kid and map, while the app is open: where the buddy is and what each quest last looked like.
let hintTaps = 0; // how often villagers have talked, so their plant lines rotate
const memory = new Map();
const spriteCache = new Map();

/** The buddy just came out of the kid's house: it stands outside the door. */
/** The buddy just came out of the garden: it stands outside the plot's gate (or at the house). */
export function cameOutOfGarden(kidId, theme) {
  const L = villageLayout(theme);
  if (!L.plot) { cameOut(kidId, theme); return; }
  const key = `${kidId}|${L.id}`;
  memory.set(key, { ...(memory.get(key) || { seen: {} }), x: L.plot.gate.x, y: L.plot.gate.y + 2, face: 1, cam: null, path: [], goal: null });
}

export function cameOut(kidId, theme) {
  const L = villageLayout(theme);
  const key = `${kidId}|${L.id}`;
  memory.set(key, { ...(memory.get(key) || { seen: {} }), x: L.start.x, y: L.start.y + 4, face: 1, cam: null });
}

// Where the Today list sent the buddy from indoors (the house, the garden, the music house):
// kid id -> { task } (a villager's quest) or { home: true }, done when the village opens.
const goals = new Map();
export function villageGoal(kidId, goal) { goals.set(kidId, goal); }

/**
 * Where the arrows to quests off screen go: each on the edge of the view, in the direction of
 * its quest, never on top of another arrow, and out of the HUD's corners.
 * list: [{ id, sx, sy, ... }] (sx, sy: the quest on screen, maybe off it); hud: the HUD's corners
 * (hudBands), or { w, h } for just a Today button in the bottom-left corner, or null.
 * Returns [{ ...q, left, top, angle }] for the quests that are off screen.
 */
export function arrowSpots(list, vw, vh, hud = null, m = 30, gap = 50) {
  const cx = vw / 2; const cy = vh / 2;
  const bl = hud?.bl || (hud?.w ? { w: hud.w, h: hud.h } : null);
  const br = hud?.br || null;
  const topBand = hud?.top || 0;
  const clear = 8 + 26; // an arrow's half and a little room
  // how far along each edge an arrow may go: [from, to]
  const span = {
    top: [m, vw - m],
    bottom: [bl ? bl.w + clear : m, vw - (br ? br.w + clear : m)],
    left: [topBand ? topBand + clear : m, vh - (bl ? bl.h + clear : m)],
    right: [topBand ? topBand + clear : m, vh - (br ? br.h + clear : m)],
  };
  const out = [];
  for (const q of list) {
    if (q.sx > 10 && q.sx < vw - 10 && q.sy > 10 && q.sy < vh - 10) continue;
    const dx = q.sx - cx; const dy = q.sy - cy;
    const kx = (cx - m) / Math.abs(dx || 1e-6); const ky = (cy - m) / Math.abs(dy || 1e-6);
    const k = Math.min(kx, ky);
    const edge = kx <= ky ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'top' : 'bottom');
    let left = cx + dx * k; let top = cy + dy * k;
    // along the top they sit under the HUD's top row
    if (edge === 'top' && topBand) top = Math.max(top, topBand + clear);
    const [a, b] = span[edge];
    if (edge === 'top' || edge === 'bottom') left = Math.max(a, Math.min(b, left)); else top = Math.max(a, Math.min(b, top));
    out.push({ ...q, edge, left, top, angle: Math.round(Math.atan2(dy, dx) * (180 / Math.PI)) });
  }
  // arrows on the same edge spread out so none hides another
  for (const edge of ['top', 'bottom', 'left', 'right']) {
    const along = edge === 'top' || edge === 'bottom' ? 'left' : 'top';
    const max = span[edge][1];
    const row = out.filter((a) => a.edge === edge).sort((a, b) => a[along] - b[along]);
    for (let i = 1; i < row.length; i += 1) row[i][along] = Math.max(row[i][along], row[i - 1][along] + gap);
    for (let i = row.length - 1; i >= 0; i -= 1) row[i][along] = Math.min(row[i][along], i === row.length - 1 ? max : row[i + 1][along] - gap);
  }
  for (const a of out) { a.left = Math.round(a.left); a.top = Math.round(a.top); }
  return out;
}

/** How far in from the view's edges the arrows reach (an arrow's middle, its half and its pulse): bubbles stay inside it. */
export const ARROW_BAND = 60;

/**
 * Where a visitor's speech bubble goes, in screen pixels: over the visitor's head if it fits,
 * else moved up (or sideways) a little, else under the visitor's feet; never past `safe`
 * ({ l, t, r, b }: inside the arrows along the edges and under the HUD's top row) and never on
 * a HUD button (`avoid`: [{ x, y, w, h }]). b: { cx: the visitor's middle, top: the bubble's top
 * when over the head, below: its top when under the feet, w, h }; most: how far it may move up or
 * down. Returns { x, y, below } (the bubble's top left), or null when it fits nowhere.
 */
export function bubbleSpot(b, safe, avoid = [], most = 60) {
  const hit = (x, y) => avoid.some((a) => x < a.x + a.w && x + b.w > a.x && y < a.y + a.h && y + b.h > a.y);
  const clampX = (x) => Math.max(safe.l, Math.min(safe.r - b.w, x));
  const x0 = clampX(b.cx - b.w / 2);
  const xs = [x0, ...avoid.flatMap((a) => [clampX(a.x - b.w), clampX(a.x + a.w)])];
  let best = null;
  for (const [base, below] of [[b.top, false], [b.below, true]]) {
    // over the head it may only go up, under the feet only down (never onto the visitor)
    const ys = below ? [base, safe.t, ...avoid.map((a) => a.y + a.h)].filter((y) => y >= base)
      : [base, safe.b - b.h, ...avoid.map((a) => a.y - b.h)].filter((y) => y <= base);
    for (const y of ys) {
      if (Math.abs(y - base) > most || y < safe.t || y + b.h > safe.b) continue;
      for (const x of xs) {
        // the tail still has to reach the visitor
        if (x + b.w < b.cx + 6 || x > b.cx - 6 || x + b.w > safe.r + 0.5 || x < safe.l - 0.5 || hit(x, y)) continue;
        const cost = Math.abs(x - (b.cx - b.w / 2)) + Math.abs(y - base) + (below ? 40 : 0);
        if (!best || cost < best.cost) best = { x, y, below, cost };
      }
    }
  }
  return best && { x: best.x, y: best.y, below: best.below };
}

// ---- a talk box stays up through a redraw ----
// The kid's screen is drawn again often while a talk box is up: the cheer after a chore ends, the
// family's copy of a save comes back, a visiting buddy changes clothes. A talk box only closes when
// the kid closes it (or walks off), so each screen remembers the box it has open (in its memory
// for the kid, as mem.talk) and opens it again, with no sound and no typing, when the screen was
// drawn again right then. app.js's render marks the open boxes just before it draws (markRedrawn).

/** Marks every open talk box under root as drawn over now (call just before root is drawn again). */
export function markRedrawn(root) {
  root.querySelectorAll('.v-dialog:not([hidden])').forEach((d) => { d.dataset.redrawn = String(Date.now()); });
}

/** The talk box a screen had open when it was just drawn again, or null (it's forgotten either way). */
export function keptTalk(mem) {
  const t = mem.talk;
  mem.talk = null;
  return t && t.box && Date.now() - Number(t.box.dataset.redrawn || 0) < 2000 ? t : null;
}

/**
 * The HUD's corners over a full-screen view (hud.js), in screen pixels from the view's edges:
 * { top, bottom, bl: { w, h }, br: { w, h }, boxes } (bl and br: the bottom corners' buttons, or null;
 * boxes: every HUD button's box, { x, y, w, h }).
 * Measured when a screen opens or the screen changes size, never per frame. Returns null when
 * there is no HUD showing (or it is hidden behind a talk box): keep the last one then.
 */
export function hudBands(section) {
  const hud = section.querySelector(':scope > .k-hud');
  const view = section.querySelector('.village-view');
  if (!hud || !view || !hud.getClientRects().length) return hud ? null : { top: 0, bottom: 0, bl: null, br: null, boxes: [] };
  const v = view.getBoundingClientRect();
  const rect = (sel) => { const el = hud.querySelector(sel); const r = el?.getClientRects().length ? el.getBoundingClientRect() : null; return r && r.width ? r : null; };
  const tops = ['.k-plate', '.k-fam', '.k-tr'].map(rect).filter(Boolean);
  const bl = rect('.v-hud'); const br = rect('.k-br');
  const boxes = [...tops, bl, br].filter(Boolean).map((r) => ({ x: r.left - v.left - 4, y: r.top - v.top - 4, w: r.width + 8, h: r.height + 8 }));
  return {
    boxes,
    top: Math.max(0, ...tops.map((r) => r.bottom - v.top)),
    bottom: Math.max(0, ...[bl, br].filter(Boolean).map((r) => v.bottom - r.top)),
    bl: bl ? { w: bl.right - v.left, h: v.bottom - bl.top } : null,
    br: br ? { w: v.right - br.left, h: v.bottom - br.top } : null,
  };
}

/**
 * One axis of a camera: where a world `size` long starts, for a view `view` screen pixels long at
 * S screen pixels a world pixel, when the HUD covers `lo` and `hi` screen pixels at its two ends.
 * A world that fits between them is centred there; otherwise the camera follows `want`, and may go
 * past the world's edges just far enough to bring them out from under the HUD.
 */
export function camAxis(size, view, S, want, lo = 0, hi = 0) {
  if (size * S <= view - lo - hi) return -(lo + (view - lo - hi - size * S) / 2) / S;
  const min = -lo / S; const max = size - (view - hi) / S;
  return Math.max(min, Math.min(max, want));
}

/** Screen pixels a world pixel: 3 on a tablet, 2 on a phone (either way up). */
export const baseScale = () => (Math.min(window.innerWidth, window.innerHeight) >= 600 ? 3 : 2);

/**
 * The scale for a room (the house, the garden, the music house) on a full screen: the biggest
 * whole number that shows all of it (4x on a 1280x800 tablet), and never smaller than the
 * village's (on a portrait tablet or a phone the view then follows the buddy, as before).
 */
export const roomScale = (W, H, vw, vh) => Math.max(baseScale(), Math.floor(Math.min(vw / W, vh / H)));

/** The buddy just came out of the Craft House: it stands outside its door. */
export function cameOutOfCraft(kidId, theme) {
  const L = villageLayout(theme);
  if (!L.craft) return;
  const key = `${kidId}|${L.id}`;
  memory.set(key, { ...(memory.get(key) || { seen: {} }), x: L.craft.door.x, y: L.craft.door.y + 4, face: 1, cam: null, path: [], goal: null });
}

/** The buddy just came out of the music house: it stands outside the music hall's door. */
export function cameOutOfMusic(kidId, theme) {
  const L = villageLayout(theme);
  if (!L.music) return;
  const key = `${kidId}|${L.id}`;
  memory.set(key, { ...(memory.get(key) || { seen: {} }), x: L.music.door.x, y: L.music.door.y + 4, face: 1, cam: null, path: [], goal: null });
}

// (kept in memory, and painted again if the tablet dropped it: 2026-12-08 the villagers vanished at
// night on the tablet, a dropped picture here baked blank into their night sprites)
function spriteUrl(kind, happy) {
  const key = `${kind}:${happy ? 1 : 0}`;
  if (!spriteCache.has(key) || lostCanvas(spriteCache.get(key))) spriteCache.set(key, drawVillager(keptCanvas(), kind, happy));
  return spriteCache.get(key);
}

// The painted land is kept for the next redraw; the season is part of the key, and the
// season's tint is done here, once per paint (never per frame).
// The land is painted FRINGE rows taller than the village: the rows above its top edge are the
// land beyond it (more forest, the sky, the moat...), painted and tinted as one picture so
// nothing is cut at the edge, then kept apart (beyond) to show where the view goes past the top.
let landCache = { key: '', canvas: null };
/** The color most of a painted land's bottom edge is (in its season and its night, as shown), or '' when it can't tell. */
function edgeColor(land, id) {
  // the galaxy's edge is a row of golden crystals: its ground is the dark of space between and above them
  const n = id === 'bg-galaxy' ? 28 : 3; const d = land.getContext('2d').getImageData(0, land.height - n, land.width, n).data;
  const bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 255) continue;
    const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const b = bins.get(k) || [0, 0, 0, 0]; b[0] += 1; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(k, b);
  }
  const best = [...bins.values()].sort((a, b) => b[0] - a[0])[0];
  return best ? `rgb(${best.slice(1).map((v) => Math.round(v / best[0])).join(', ')})` : '';
}
function land(L, color, areas = [], se = null) {
  const key = `${L.id}|${color}|${areas.map((a) => `${a.side}:${a.kind}`).join(',')}|${se ? `${se.season}${Math.round(se.progress * 20)}` : ''}`;
  // a kept picture the tablet dropped (pixelkit.js lostCanvas) is painted again
  if (landCache.key !== key || [landCache.canvas, landCache.base, landCache.beyond].some((c) => c && lostCanvas(c))) {
    // a map that paints its own seasons (the fjord) is told the season; the others are tinted
    const own = L.ownSeasons && se;
    // noted as it is painted (nightfx.js): where the windows, roofs and doors went, for the night and December
    // ...and where the chimneys smoke, which is left off the picture: it rises for real (ambient.js)
    const { result: { result: tall, smoke }, cells } = nightProbe(() => liveSmoke(() => paintVillage(document.createElement('canvas'), L, { homeRoof: color, areas, above: FRINGE, ...(own ? { season: se.season, progress: se.progress } : {}) })));
    // the dome over the kid's garden on the maps where the garden needs one (villageplot.js)
    const dome = L.plot && domeKind(L.id, SHIELDS[L.id]);
    if (dome) { const tc = tall.getContext('2d'); tc.save(); tc.translate(0, FRINGE); domeB(painter(tc), L.plot, dome); tc.restore(); }
    const cut = (src, y, h) => { const c = keptCanvas(L.W, h); c.getContext('2d').drawImage(src, 0, -y); return c; };
    const shown = se && !own ? tintLand(tall, se, L.id, FRINGE) : tall;
    const base = cut(tall, FRINGE, L.H);
    landCache = { key, canvas: shown === tall ? base : cut(shown, FRINGE, L.H), base, beyond: cut(shown, 0, FRINGE), probe: { cells, marks: tall.kqMarks ? tall.kqMarks.subarray(FRINGE * L.W) : null }, smoke, feet: tall.kqFeet ? tall.kqFeet.subarray(FRINGE * L.W) : null };
  }
  return landCache.canvas;
}

/**
 * Starts every village inside root. handlers: {
 *   onTask(taskId, el): the kid says a quest is done (or wants to start it),
 *   onChest(el): the buddy reached the treasure,
 *   onShop(): the kid wants to go into the buddy shop,
 *   onHome(): the buddy went in the door of the kid's house,
 *   onMusic(): the buddy went in the door of the music house,
 *   onCraft(): the buddy went in the door of the Craft House,
 *   onBakery(): the buddy went in the bakery's door (the little games),
 *   onGarden(): the buddy went through to the garden behind the kid's house,
 *   onVisitor(el), onLandmark(el, layer), fishCatch(rod),
 *   sound(name): a little sound ('tap', 'talk'),
 * }
 */
export function mountVillages(root, handlers) {
  root.querySelectorAll('.village:not([data-live])').forEach((section) => mount(section, handlers));
}

function mount(section, handlers) {
  section.dataset.live = '1';
  const data = JSON.parse(section.dataset.v);
  const L = villageLayout(data.theme);
  const { W, H } = L;
  const view = section.querySelector('.village-view');
  const world = section.querySelector('.village-world');
  const buddyEl = section.querySelector('.v-buddy');
  const flip = section.querySelector('.v-flip');
  const arrows = section.querySelector('.v-arrows');
  const dialog = section.querySelector('.v-dialog');
  const targetEl = section.querySelector('.v-target');
  const chestEl = section.querySelector('.v-chest');
  const keeperEl = section.querySelector('.villager.keeper');
  const people = data.people;
  const els = new Map([...section.querySelectorAll('.villager[data-vid]')].map((el) => [el.dataset.vid, el]));
  const allQuests = people.flatMap((p) => p.tasks);
  const doneAll = (p) => p.tasks.every((t) => t.st === 'done');

  // the land and the villagers' faces
  const canvas = section.querySelector('.village-land');
  const se = seasonNow(data.today);
  land(L, data.color || '#e03131', data.areas, se);
  // December's lights and the night (xmasvillage.js): the land at night, and what stands on it
  const dressed = dressLand(L, landCache, { today: data.today, snow: se.season === 'winter' });
  se.night = dressed.night;
  // kept in memory, not on the GPU (willReadFrequently, the first getContext decides): Chrome on the
  // phones and the tablet drops a big GPU canvas's pixels when the phone runs short of memory
  // (2026-12-13, the fourth time the land went blank); one in memory keeps them
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(dressed.land, 0, 0);
  // over the top edge (where the view goes past it, to bring the house's name out from under the
  // HUD) the land carries on: the strip painted along with it (land() above), in the night's
  // colors when it is dark
  const fringe = document.createElement('canvas');
  fringe.className = 'v-fringe';
  fringe.setAttribute('aria-hidden', 'true');
  fringe.width = W; fringe.height = FRINGE;
  fringe.style.cssText = `top:${-FRINGE}px;width:${W}px;height:${FRINGE}px`;
  const fringeCtx = fringe.getContext('2d', { willReadFrequently: true }); // kept in memory, like the land
  if (dressed.beyond) fringeCtx.drawImage(dressed.beyond, 0, 0);
  canvas.after(fringe);
  dressed.mount(section, world, { xmas: handlers.xmas }); // handlers.xmas: Santa and the advent house (advent-ui.js)
  const paintSprite = (el, kind, happy) => {
    const c = el.querySelector('.v-sprite');
    // at night the villager's own pixels take the night colors (moonlit, or warm under a lamp:
    // xmasvillage.js marked .v-lit), never a CSS filter on the canvas (nightfx.js nightPixels)
    const day = spriteUrl(kind, happy);
    const src = dressed.night ? folkSprite(day, L.id, el.classList.contains('v-lit')) : day;
    c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
  };
  const paintFolk = () => {
    for (const p of people) paintSprite(els.get(p.id), p.kind, doneAll(p));
    if (keeperEl) paintSprite(keeperEl, 'badger', data.shop.open);
  };
  paintFolk();
  // Chrome on the tablet can wipe a canvas on the screen too when memory runs short (it fires
  // contextrestored, the canvas blank, or on the phones sometimes nothing at all): the land, the
  // villagers and the family's flowers are painted only when the village opens, so they are painted
  // again then, whenever the app comes back to the front, and whenever a look finds the land blank
  let bloomPaint = null; // the family's flowers on the land and their trees (villagebloom.js), once mounted
  const repaint = () => {
    if (!section.isConnected || lostCanvas(canvas)) return; // a lost canvas: painted on contextrestored
    if ([dressed.land, dressed.beyond].some((c) => c && lostCanvas(c))) {
      // the kept land itself was dropped: paint it afresh (land() above), and its night
      land(L, data.color || '#e03131', data.areas, se);
      const fresh = dressLand(L, landCache, { today: data.today, snow: se.season === 'winter' });
      dressed.land = fresh.land; dressed.beyond = fresh.beyond;
    }
    const lc = canvas.getContext('2d');
    lc.clearRect(0, 0, canvas.width, canvas.height); lc.drawImage(dressed.land, 0, 0);
    if (dressed.beyond) { fringeCtx.clearRect(0, 0, fringe.width, fringe.height); fringeCtx.drawImage(dressed.beyond, 0, 0); }
    paintFolk();
    bloomPaint?.();
  };
  // the villagers' sprites are small (never on the GPU), but Chrome can still say it wiped them
  for (const c of section.querySelectorAll('.villager .v-sprite')) c.addEventListener('contextrestored', repaint);

  // under the sea and on the moon, everyone wears a fishbowl to breathe (over any hat)
  if (BOWL_THEMES.includes(L.id)) {
    const urls = new Map();
    const bowl = (host, w, h, place) => {
      const key = `${w}x${h}`;
      if (!urls.has(key)) urls.set(key, bowlCanvas(w, h, L.id).toDataURL());
      const b = document.createElement('span');
      b.className = 'v-bowl';
      b.setAttribute('aria-hidden', 'true');
      b.style.cssText = `background-image:url(${urls.get(key)});width:${w}px;height:${h}px;${place}`;
      host.append(b);
    };
    bowl(flip, 20, 20, 'left:2px;top:0');
    section.querySelectorAll('.v-vbuddy').forEach((el) => bowl(el, 20, 20, 'left:2px;top:0'));
    const folkBowl = (el, kind) => bowl(el.querySelector('.v-behind'), 20, headRows(kind) + 4, `left:-2px;bottom:${villagerGrid(kind).length - headRows(kind) - 2}px`);
    for (const p of people) folkBowl(els.get(p.id), p.kind);
    if (keeperEl) folkBowl(keeperEl, 'badger');
  }

  const memKey = `${data.kid}|${L.id}`;
  const mem = memory.get(memKey) || { x: L.start.x, y: L.start.y, seen: {} };
  memory.set(memKey, mem);
  // ponds can't be walked through; visitors, the shopkeeper and the landmark are stood round
  const lm = data.landmark;
  const grid = makeGrid(L, people, [
    ...data.areas.filter((a) => a.kind === 'pond').map((a) => [a.x - 2, a.y - 2, a.w + 4, a.h + 4]),
    ...Object.values(data.spots).map((p) => [p.x - 7, p.y - 8, 14, 10]),
    ...(L.shop ? [[L.shop.x - 7, L.shop.y - 8, 14, 10]] : []),
    ...(lm ? [landmarkBlock(lm)] : []),
    ...dressed.blocks, // the December tree, lanterns and advent house
  ]);
  // a walk the buddy was in the middle of goes on when the village is drawn again (a family update),
  // as it does in the rooms (roomwalk.js); one left for another screen a while ago doesn't
  const walkOn = mem.path?.length && Date.now() - mem.at < 2000;
  // what it was walking to, as it is in this drawing: a visitor, a play patch or the landmark is
  // another element now, and a walk the map's own life had asked for ended with the old drawing
  const goalNow = (g) => {
    if (!g || g.life || g.flee || (g.person && !people.some((p) => p.id === g.person))) return null;
    const el = g.visitor || g.landmark;
    if (!el) return g;
    const same = [...section.querySelectorAll(`.${el.classList[0]}`)].find((o) => (el.dataset.id ? o.dataset.id === el.dataset.id : o.style.left === el.style.left));
    return same ? { ...g, [g.visitor ? 'visitor' : 'landmark']: same } : null;
  };
  const me = { x: mem.x, y: mem.y, path: walkOn ? mem.path : [], goal: walkOn ? goalNow(mem.goal) : null, face: mem.face || 1 };
  if (me.path.length) buddyEl.classList.add('walking');
  let S = 3;
  let cam = { x: 0, y: 0 };
  let vw = 0; let vh = 0;
  // beyond the bottom edge of the village (the view goes past it a little for the HUD, and further
  // while someone down there talks, see below), its ground carries on, as it looks right now
  const ground = edgeColor(dressed.land, L.id) || MAP_THEMES[L.id]?.ground?.[0];
  if (ground) view.style.background = ground;

  // The "Morning quests" signs again, now that the view's size is known: each is whole in the view
  // that shows it (the morning one where the buddy starts, the other where it stands), inside the
  // arrows along the edges, and clear of the visitors' bubbles and the villagers. Once, not per frame.
  {
    const S0 = baseScale(); const ww = view.clientWidth / S0; const wh = view.clientHeight / S0;
    // in December also clear of the advent house (its door and its 25) and the village tree
    const avoid = [...signAvoid(data.spots, people), ...(dressed.advent ? [[...dressed.advent.box, 3]] : []), ...(dressed.scene?.tree ? [[dressed.scene.tree.x - 15, dressed.scene.tree.y - 40, 30, 40, 3]] : [])];
    if (ww && (ww < W || wh < H)) {
      for (const el of section.querySelectorAll('.v-label.period[data-sign]')) {
        const label = L.labels[el.dataset.sign];
        if (!label) continue;
        const from = el.dataset.sign === 'morning' ? L.start.x : label[0];
        const l = Math.max(0, Math.min(W - ww, from - ww / 2));
        const m = Math.min(ARROW_BAND / S0, Math.max(0, (ww - el.offsetWidth) / 2 - 4));
        const win = ww < W ? { l: l + m, r: l + ww - m } : { l: 0, r: W };
        // the morning sign is also whole top to bottom in the view where the buddy starts
        if (el.dataset.sign === 'morning' && wh < H) { const t = Math.max(0, Math.min(H - wh, L.start.y - 12 - wh / 2)); win.t = t + 4; win.b = t + wh - 4; }
        const [x, y] = labelSpot(label, avoid, L, { w: el.offsetWidth, win });
        el.style.left = `${x}px`; el.style.top = `${y}px`;
      }
    }
  }

  // The HUD covers the view's top and bottom rows. Everything the kid needs (the villagers and
  // their chore bubbles, the shopkeeper, the chest, the doors, the signs, the landmark) must be
  // able to come out from under it: where one stands at the very top or bottom of the village,
  // the view may go past that edge by just enough (only then, and only that far).
  const needed = [
    ...people.map((p) => [p.y - 40, p.y + 2]),
    ...(L.shop ? [[L.shop.y - 40, L.shop.y + 2]] : []),
    [L.chest.y - 16, L.chest.y + 2],
    [L.home.y + L.home.h - 34, L.home.y + L.home.h + 2],
    ...(L.music ? [[L.music.y + L.music.h - 34, L.music.y + L.music.h + 2]] : []),
    ...(L.craft ? [[L.craft.y + L.craft.h - 34, L.craft.y + L.craft.h + 2]] : []),
    ...[...section.querySelectorAll('.v-label.period, .v-label.home-label, .v-garden')].map((el) => { const y = parseFloat(el.style.top) || 0; return [y - 2, y + 20]; }),
  ];
  const keyTop = Math.min(...needed.map((n) => n[0]));
  const keyBottom = Math.max(...needed.map((n) => n[1]));
  // and the same things as boxes [x, y, w, h], so the view can step aside when a HUD button would sit on one
  const signBox = (el) => { const w = el.offsetWidth || 40; const x = parseFloat(el.style.left) || 0; const y = parseFloat(el.style.top) || 0; return el.classList.contains('v-garden') ? [x, y, w, 20] : [x - w / 2, y, w, 12]; };
  const keyBoxes = [
    ...people.map((p) => [p.x - 10, p.y - 40, 20, 42]),
    ...(L.shop ? [[L.shop.x - 10, L.shop.y - 40, 20, 42]] : []),
    [L.chest.x - 12, L.chest.y - 16, 24, 18],
    [L.home.x + L.home.w / 2 - 14, L.home.y + L.home.h - 34, 28, 36],
    ...(L.music ? [[L.music.x + L.music.w / 2 - 14, L.music.y + L.music.h - 34, 28, 36]] : []),
    ...(L.craft ? [[L.craft.x + L.craft.w / 2 - 14, L.craft.y + L.craft.h - 34, 28, 36]] : []),
    ...[...section.querySelectorAll('.v-label.period, .v-label.home-label, .v-garden')].map(signBox),
  ];
  let bands = { top: 0, bottom: 0, bl: null, br: null, boxes: [] };
  let pad = { lo: 0, hi: 0 };
  // while a talk box is up: top, where it starts in the view with all its words in it (screen pixels);
  // low, the lowest village row that must show above it (the feet of the buddy and of whoever talks)
  let talk = { top: 0, low: 0 };

  const showLand = section.querySelector('.v-show canvas.map-land');
  const measure = () => {
    vw = view.clientWidth; vh = view.clientHeight;
    S = baseScale();
    bands = hudBands(section) || bands;
    pad = {
      lo: Math.max(0, bands.top / S + 2 - keyTop) * S,
      hi: Math.max(0, keyBottom - (H - bands.bottom / S - 2)) * S,
    };
    // the treasure map's show plays over the view (mapshow.js sizes itself from this canvas)
    if (showLand) { showLand.width = Math.ceil(vw / S); showLand.height = Math.ceil(vh / S); showLand.parentElement.dataset.scale = S; }
  };
  // on the way to the landmark and while there, the view takes in the buddy and all of it
  let atLandmark = false;
  const camTarget = () => {
    const fx = lm && (atLandmark || me.goal?.landmark) ? (Math.min(me.x - 12, lm.x) + Math.max(me.x + 12, lm.x + lm.w)) / 2 : me.x;
    // if the buddy and a big landmark don't both fit (phones), the buddy always stays fully in view
    const left = Math.max(me.x + 16 - vw / S, Math.min(me.x - 16, fx - vw / S / 2));
    // while someone is talking, the buddy sits higher up, above the talk box
    const at = dialog.hidden ? 0.5 : 0.3;
    const x = camAxis(W, vw, S, left);
    let y = camAxis(H, vh, S, me.y - 12 - (vh / S) * at, pad.lo, pad.hi);
    // ...and always clear of it, the speaker too: near the bottom of the village the view goes past
    // the edge by what that takes
    if (!dialog.hidden) y = Math.max(y, talk.low - talk.top / S);
    // The step aside from the HUD (below) waits until the buddy stands still. Worked out on every
    // frame of a walk, it held the view still, then let it jump when the step ran out, again and
    // again: the screen shook instead of following the buddy.
    if (me.path.length) { nudge = 0; return { x, y }; }
    return { x, y: dialog.hidden ? clearOfHud(x, y) : y };
  };
  // A HUD button sitting on a villager, the chest, a door or a sign: the view moves up or down a
  // little (the smallest step that clears them all, keeping the buddy in view), and keeps that
  // step while it still works, so it doesn't flicker. Only sums: nothing is measured per frame.
  let nudge = 0;
  const hides = (cx, cy) => bands.boxes.some((b) => keyBoxes.some(([x, y, w, h]) => {
    const sx = (x - cx) * S; const sy = (y - cy) * S;
    return sx < b.x + b.w && sx + w * S > b.x && sy < b.y + b.h && sy + h * S > b.y;
  }));
  const clearOfHud = (cx, cy) => {
    if (!bands.boxes.length) return cy;
    const lo = -pad.lo / S; const hi = Math.max(lo, H - (vh - pad.hi) / S);
    const ok = (d) => {
      const y = cy + d;
      if (y < lo - 0.01 || y > hi + 0.01) return false;
      const by = (me.y - y) * S; // the buddy stays well inside the view
      return by > bands.top + 30 && by < vh - bands.bottom - 10 && !hides(cx, y);
    };
    if (ok(0)) { nudge = 0; return cy; }
    if (nudge && ok(nudge)) return cy + nudge;
    const most = Math.ceil(Math.max(bands.top, bands.bottom) / S) + 12;
    for (let d = 0; d <= most; d += 3) {
      if (ok(d)) { nudge = d; return cy + d; }
      if (d && ok(-d)) { nudge = -d; return cy - d; }
    }
    nudge = 0;
    return cy;
  };
  measure();
  cam = mem.cam && mem.S === S ? { ...mem.cam } : camTarget();

  // everybody is out of sight where they stand behind a house, a tree, a sign... (behind.js)
  const standing = { feet: landCache.feet, W, H };
  const hideMe = behind(buddyEl, standing, { w: 24, h: 24, under: 1 });
  for (const el of section.querySelectorAll('.villager')) behind(el, standing, { w: 16, h: 22 })(parseFloat(el.style.left), parseFloat(el.style.top));

  const place = () => {
    world.style.transform = `translate(${Math.round(-cam.x * S)}px, ${Math.round(-cam.y * S)}px) scale(${S})`;
    buddyEl.style.left = `${me.x}px`;
    buddyEl.style.top = `${me.y}px`;
    buddyEl.style.zIndex = Math.round(me.y);
    flip.style.transform = me.face < 0 ? 'scaleX(-1)' : '';
    hideMe(me.x, me.y, buddyEl.classList.contains('v-riding') || buddyEl.classList.contains('v-atop') || buddyEl.classList.contains('v-afloat'));
  };

  // ---- talking ----
  const personById = (id) => people.find((p) => p.id === id);
  const closeDialog = () => { dialog.hidden = true; dialog.innerHTML = ''; section.classList.remove('talking'); mem.talk = null; };
  // text: the words, typed out (or all at once when the box comes back after a redraw)
  const open = (dialogHtml, kind, happy, vid, text = '', quiet = false) => {
    mem.talk = { box: dialog, args: [dialogHtml, kind, happy, vid, text] };
    dialog.innerHTML = dialogHtml;
    const src = spriteUrl(kind, happy);
    const pc = dialog.querySelector('.v-portrait canvas');
    pc.width = src.width; pc.height = src.height;
    pc.getContext('2d').drawImage(src, 0, 0);
    dialog.hidden = false;
    dialog.dataset.vid = vid;
    section.classList.add('talking');
    dialog.querySelector('.v-text').textContent = text; // all the words in, to see how tall the box gets
    const who = vid === 'shop' ? L.shop : personById(vid);
    talk = { top: dialog.offsetTop, low: Math.max(me.y, who ? who.y : 0) + 5 };
    if (quiet) return;
    dialog.querySelector('.v-text').textContent = '';
    handlers.sound?.('talk');
    typeText(text);
  };
  // the words appear a few letters at a time, like an old game; a tap shows them all
  const typeText = (text) => {
    const $t = dialog.querySelector('.v-text');
    let n = 0;
    clearInterval(dialog.typer);
    dialog.typer = setInterval(() => { n += 2; $t.textContent = text.slice(0, n); if (n >= text.length) clearInterval(dialog.typer); }, 30);
    $t.onclick = () => { clearInterval(dialog.typer); $t.textContent = text; };
  };
  const card = (name, text, quest, buttons) => `
      <div class="v-portrait"><canvas width="16" height="16"></canvas></div>
      <div class="v-talk">
        <b class="v-name">${esc(name)}</b>
        <p class="v-text"></p>
        ${quest}
        <div class="v-buttons">${buttons}</div>
      </div>`;
  const questCard = (q) => `<div class="v-quest"><span class="v-quest-icon">${esc(q.icon)}</span><span><b>${esc(q.task)}</b><small>${esc(q.sub)}</small>${q.plan ? `<small class="v-plan">${icon('note-t')} Your plan: “${esc(q.plan)}”</small>` : ''}</span></div>`;
  const doLabel = (q) => (q.timer && !/^Time done/.test(q.sub) ? '▶ Start the timer' : q.verify === 'parent' ? `<span>${icon('hand')} I did it! Ask a parent</span>` : '✓ I did it!');

  const say = (p, mode, focus = null) => {
    const name = data.name;
    const el = els.get(p.id);
    // a quest picked from the Today list is the one talked about (unless it's done already)
    const picked = focus && p.tasks.find((t) => t.id === focus && t.st !== 'done');
    const q = picked || activeQuest(p.tasks);
    const coach = p.kind === 'coach';
    const more = p.tasks.filter((t) => t.st === 'todo' || t.st === 'current');
    // the next quest may be waiting in the kid's house (bed, teeth, floor)
    const next = allQuests.find((t) => t.st === 'current') || (data.home?.now ? { task: data.home.task, icon: data.home.icon, home: true } : null);
    const nextOwner = next && !next.home && people.find((o) => o.tasks.includes(next));
    const goNext = next?.home ? `<button class="btn" data-v="go" data-to="home">Next quest: ${esc(next.icon)}</button>`
      : next && nextOwner !== p ? `<button class="btn" data-v="go" data-to="${esc(nextOwner.id)}">Next quest: ${esc(next.icon)}</button>` : '';
    let text; let buttons; let quest = '';
    // bonus exercise is never part of the plan, so the coach never says to do the plan first
    const offPlan = !coach && data.planned && next && q.st === 'todo' && next !== q;
    if (mode === 'thanks' || doneAll(p)) {
      text = THANKS[p.kind](name);
      if (coach && data.coach?.line) text += ` ${data.coach.line}`;
      const just = mode === 'thanks' ? p.tasks.filter((t) => t.st === 'done').pop() : null;
      if (more.length) {
        // this villager has another quest: it's handed over right away
        text += ' I\'ve got another quest for you!';
        quest = questCard(more[0]);
        buttons = `<button class="btn" data-v="do" data-q="${esc(more[0].id)}">${doLabel(more[0])}</button><button class="btn ghost" data-v="bye">Later</button>`;
      } else {
        // following the plan gets noticed, and the next step is one tap away
        if (just && data.planned && just.step) text += next ? ` That's step ${just.step} of your plan. Next up: ${next.task}!` : ' And that was the last step of your plan!';
        else if (just && next) text += ` Next up: ${next.task}.`;
        buttons = `${goNext}<button class="btn ${goNext ? 'ghost' : ''}" data-v="bye">Bye!</button>`;
      }
    } else if (mode === 'pending' || q.st === 'pending') {
      text = 'Great job! Now a grown-up needs to check it. I\'ll wait right here.';
      if (more.length) {
        text += ' While we wait, here\'s another one:';
        quest = questCard(more[0]);
        buttons = `<button class="btn" data-v="do" data-q="${esc(more[0].id)}">${doLabel(more[0])}</button><button class="btn ghost" data-v="bye">Later</button>`;
      } else {
        const waiting = p.tasks.find((t) => t.st === 'pending');
        buttons = `<button class="btn" data-v="do" data-q="${esc(waiting.id)}"><span>${icon('hand')} Ask a parent now</span></button><button class="btn ghost" data-v="bye">Later</button>`;
      }
    } else {
      text = HELLO[p.kind](name);
      if (coach && data.coach?.line) text = `${text.replace(/:$/, '.')} ${data.coach.line}`;
      if (more.length > 1 && !picked) text += ` (I have ${more.length} quests for you today. Here's the first.)`;
      // off the plan's order: point to the planned step, but never block this one
      if (offPlan) text = `Hi ${name}! Your plan says ${next.task} comes first. I can wait, or you can do mine now.`;
      else if (data.planned && q.st === 'current' && q.step) text += ` (Step ${q.step} of your plan.)`;
      quest = questCard(q);
      buttons = offPlan
        ? `${goNext.replace('Next quest', 'Go to my plan')}<button class="btn ghost" data-v="do" data-q="${esc(q.id)}">${doLabel(q)}</button>`
        : `<button class="btn" data-v="do" data-q="${esc(q.id)}">${doLabel(q)}</button><button class="btn ghost" data-v="bye">Not yet</button>`;
    }
    // sometimes a villager mentions the family's plants, so kids can see why they grow or droop
    if (!coach && mode !== 'pending' && q.st !== 'pending') {
      const hint = bloomHint(data.bloom?.hint, `${data.bloom?.today}|${p.id}|${hintTaps += 1}`);
      if (hint) text += ` ${hint}`;
      // in the first days of a season (or when a parent is trying one), a villager may say so
      else if (isNewSeason(se.progress, se.tried)) { const line = seasonLine(se.season, `${data.today}|${p.id}|${hintTaps}`); if (line) text += ` ${line}`; }
    }
    // a photo request (photoreq.js): the villager asks too
    if (!coach && data.asks?.[p.kind]) text += ` And one more thing: ${data.asks[p.kind]} 📷`;
    open(card(villagerName(p.kind), text, quest, buttons), p.kind, doneAll(p) || mode === 'thanks', p.id, text);
    el?.classList.add('chatting');
    setTimeout(() => el?.classList.remove('chatting'), 600);
  };
  // the shopkeeper: the buddy shop opens once every quest is done and checked
  const sayShop = () => {
    const s = data.shop;
    const text = s.open
      ? `Welcome, ${data.name}! ${s.evening ? 'Your day quests are done (evening ones can wait till tonight)' : 'All your quests are done'}, so the shop is open. Come on in!`
      : `Hi ${data.name}! My shop opens when ${s.evening ? "today's day quests" : "all of today's quests"} are done and a grown-up has checked them.${s.evening ? ' Evening quests can wait.' : ''}${s.left ? ` ${s.left} to go!` : ''} See you then!`;
    const buttons = s.open ? `<button class="btn" data-v="shop"><span>${icon('shirt')} Shop</span></button><button class="btn ghost" data-v="bye">Bye!</button>` : '<button class="btn" data-v="bye">OK!</button>';
    open(card(villagerName('badger'), text, '', buttons), 'badger', s.open, 'shop', text);
  };
  // the music hall is locked until the first piano: the frog who looks after it says how far off it is
  const sayMusic = () => {
    const n = data.music.left;
    const text = `Ribbit! This is the music house, ${data.name}. It opens when you earn your first piano with ${data.music.need} piano days. They don't have to be in a row!${n ? ` Just ${n} more piano ${n === 1 ? 'day' : 'days'} to go!` : ''} Keep practicing!`;
    open(card(villagerName('frog'), text, '', '<button class="btn" data-v="bye">OK!</button>'), 'frog', false, 'music', text);
  };
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    e.stopPropagation();
    if (b.dataset.v === 'shop') { closeDialog(); handlers.onShop?.(); return; }
    const p = personById(dialog.dataset.vid);
    if (b.dataset.v === 'bye' || !p) { closeDialog(); return; }
    if (b.dataset.v === 'do') { closeDialog(); handlers.onTask(b.dataset.q || activeQuest(p.tasks).id, els.get(p.id)); }
    if (b.dataset.v === 'go' && b.dataset.to === 'home') { closeDialog(); goHome(); return; }
    if (b.dataset.v === 'go') { const q = personById(b.dataset.to); if (q) goTalk(q); }
  });

  // ---- arriving ----
  const arrive = () => {
    const goal = me.goal;
    me.goal = null;
    buddyEl.classList.remove('walking');
    targetEl.hidden = true;
    if (!goal) return;
    if (goal.person) {
      const p = personById(goal.person);
      me.face = p.x >= me.x ? 1 : -1;
      say(p, undefined, goal.focus);
    } else if (goal.shop) {
      me.face = L.shop.x >= me.x ? 1 : -1;
      sayShop();
    } else if (goal.chest) {
      handlers.onChest(chestEl);
    } else if (goal.home) {
      // in through the door (house.js takes it from here)
      me.face = 1;
      buddyEl.classList.add('going-in');
      setTimeout(() => handlers.onHome?.(), 380);
    } else if (goal.garden) {
      // round the back of the house (garden.js takes it from here)
      me.face = 1;
      buddyEl.classList.add('going-in');
      setTimeout(() => handlers.onGarden?.(), 380);
    } else if (goal.music) {
      if (data.music.tier) {
        // in through the music hall's door (musichouse.js takes it from here)
        me.face = 1;
        buddyEl.classList.add('going-in');
        setTimeout(() => handlers.onMusic?.(), 380);
      } else sayMusic();
    } else if (goal.craft) {
      // in through the Craft House's door (crafthouse.js takes it from here)
      me.face = 1;
      buddyEl.classList.add('going-in');
      setTimeout(() => handlers.onCraft?.(), 380);
    } else if (goal.bakery) {
      // in through the bakery's door (little.js takes it from here)
      me.face = 1;
      buddyEl.classList.add('going-in');
      setTimeout(() => { buddyEl.classList.remove('going-in'); handlers.onBakery?.(); }, 380);
    } else if (goal.visitor) {
      me.face = goal.x >= me.x ? 1 : -1;
      visitorTap(goal.visitor);
    } else if (goal.landmark) {
      me.face = lm && lm.x + lm.w / 2 >= me.x ? 1 : -1;
      goal.landmark.dataset.wake = String(performance.now()); // a landmark drawn for the village wakes up to say hello
      atLandmark = true;
      handlers.onLandmark?.(goal.landmark, section.querySelector('.v-show'));
    } else if (goal.life) {
      goal.life(); // the map's moving things sent the buddy here (the Wild West's train, its mine)
    } else if (goal.flee) {
      // safe! carry on to wherever the buddy was going
      setTimeout(() => buddyEl.classList.remove('scared'), 900);
      if (goal.resume) walkTo(goal.resume.x, goal.resume.y, goal.resume.goal);
    }
  };
  // a crab snapped at the buddy: it runs a short way off, then carries on
  const flee = (fx, fy) => {
    if (!dialog.hidden || me.goal?.flee) return false;
    const end = me.path[me.path.length - 1];
    // carry on afterwards only if the buddy was off to see someone (not back to the crab!)
    const resume = end && me.goal ? { x: end.x, y: end.y, goal: me.goal } : null;
    const dx = me.x - fx; const dy = me.y - fy; const d = Math.hypot(dx, dy) || 1;
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const a = Math.atan2(dy / d, dx / d) + turn;
      const to = { x: me.x + Math.cos(a) * 44, y: me.y + Math.sin(a) * 44 };
      const path = findPath(grid, me, to);
      if (!path.length) continue;
      const last = path[path.length - 1];
      if (Math.hypot(last.x - to.x, last.y - to.y) > 16) continue;
      me.path = path;
      me.goal = { flee: true, resume };
      targetEl.hidden = true;
      buddyEl.classList.add('walking', 'scared');
      handlers.sound?.('tap');
      return true;
    }
    return false;
  };
  const walkTo = (x, y, goal = null) => {
    closeDialog();
    atLandmark = false;
    me.path = findPath(grid, me, { x, y });
    me.goal = goal;
    if (!me.path.length) { arrive(); return; }
    buddyEl.classList.add('walking');
  };
  const near = (spot) => Math.hypot(me.x - spot.x, me.y - spot.y) < 22;
  const goTalk = (p, focus = null) => {
    const spot = standSpot(grid, p.x, p.y, me.x);
    if (near(spot)) { me.face = p.x >= me.x ? 1 : -1; say(p, undefined, focus); return; }
    walkTo(spot.x, spot.y, { person: p.id, focus });
  };
  const goHome = () => walkTo(L.start.x, L.start.y, { home: true });
  // to the garden: in at the plot's gate (or round the back of the house, on a map without a plot)
  const goGarden = () => (L.plot ? walkTo(L.plot.gate.x, L.plot.gate.y, { garden: true }) : walkTo(L.start.x, L.start.y, { garden: true }));
  // the Today list's Go: walk to whoever gives a quest (or in at the door for a house chore)
  section.goTask = (id) => {
    const p = people.find((o) => o.tasks.some((t) => t.id === id));
    if (p) { goTalk(p, id); return true; }
    return false;
  };
  section.goHome = goHome;
  const goShop = () => {
    const spot = standSpot(grid, L.shop.x, L.shop.y, me.x);
    if (near(spot)) { sayShop(); return; }
    walkTo(spot.x, spot.y, { shop: true });
  };
  const goChest = () => {
    const spot = standSpot(grid, L.chest.x, L.chest.y, me.x);
    if (near(spot)) { handlers.onChest(chestEl); return; }
    walkTo(spot.x, spot.y, { chest: true });
  };

  // ---- visitors ----
  // a visitor (or the kid's own play patch) does what it does on the map; its bubble then shows a while
  const talkUntil = new Map();
  const visitorTap = (el) => {
    handlers.onVisitor?.(el);
    const who = el.classList.contains('v-visitor') ? el : null;
    if (who) { talkUntil.set(who, performance.now() + readMs(who.querySelector('.visitor-bubble')?.textContent, 5000)); section.querySelectorAll('.v-visitor').forEach((x) => x.classList.toggle('talking', x === who || x.classList.contains('news') || x.classList.contains('cheering'))); }
  };
  const goVisitor = (el) => {
    const sp = data.spots[el.dataset.id];
    if (!sp) return;
    // stand on the near side, or behind a fisher (the pond is in front)
    const spot = sp.role === 'fish' ? { x: sp.x - sp.face * 22, y: sp.y + 2 } : standSpot(grid, sp.x, sp.y, me.x);
    if (near(spot)) { visitorTap(el); return; }
    walkTo(spot.x, spot.y, { visitor: el, x: sp.x });
  };
  // visitors take turns talking, one bubble at a time (news always shows)
  const visitors = [...section.querySelectorAll('.v-visitor')];
  // where each visitor is now (their spot, unless they're still walking in)
  const vpos = new Map(visitors.map((el) => [el, { ...(data.spots[el.dataset.id] || { x: 0, y: 0 }) }]));
  let talker = 0;
  const talkTimer = setInterval(() => {
    if (!section.isConnected) { clearInterval(talkTimer); return; }
    if (visitors.length < 2 || document.visibilityState !== 'visible') return;
    if (visitors.some((x) => (talkUntil.get(x) || 0) > performance.now())) return;
    talker = (talker + 1) % visitors.length;
    visitors.forEach((x, i) => x.classList.toggle('talking', i === talker || x.classList.contains('news') || x.classList.contains('cheering')));
  }, 4000);
  // now and then a fisher reels something in
  const fishers = visitors.filter((x) => x.classList.contains('fishing'));
  const fishTimer = fishers.length && handlers.fishCatch ? setInterval(() => {
    if (!section.isConnected) { clearInterval(fishTimer); return; }
    if (document.visibilityState !== 'visible' || Math.random() > 0.4) return;
    const el = fishers[Math.floor(Math.random() * fishers.length)];
    if (el.classList.contains('reeling')) return;
    const got = handlers.fishCatch(Number(el.dataset.rod) || 1, L.id);
    if (!got) return;
    el.querySelector('.v-catch').innerHTML = got.svg;
    el.classList.add('reeling');
    setTimeout(() => {
      el.querySelector('.visitor-bubble').firstChild.textContent = `${got.rare ? 'WOW! ' : ''}I caught ${/^[aeiou]/i.test(got.name) ? 'an' : 'a'} ${got.name}! ${got.icon}`;
      talkUntil.set(el, performance.now() + readMs(el.querySelector('.visitor-bubble').textContent, 4000));
      visitors.forEach((x) => x.classList.toggle('talking', x === el || x.classList.contains('news') || x.classList.contains('cheering')));
    }, 900);
    setTimeout(() => el.classList.remove('reeling'), 3400);
  }, 9000) : 0;

  // ---- visitors walking in ----
  // The first time the visitors show on a day (on this device), they walk in to their spots from
  // the nearest edge of the village, or from a path, along the same walking grid as the buddy.
  const walkers = [];
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (visitors.length && !arrivedToday(data.kid, data.today) && !reduce) {
    visitors.forEach((el, i) => {
      const sp = data.spots[el.dataset.id];
      const from = sp && arrivalStart(L, grid, sp);
      if (!from) return;
      const path = findPath(grid, from, sp);
      // the spot itself is stood round on the grid: the last step goes onto it
      const last = path[path.length - 1];
      if (!last || Math.hypot(last.x - sp.x, last.y - sp.y) > 0.5) path.push({ x: sp.x, y: sp.y });
      const len = path.reduce((d, q, k) => d + Math.hypot(q.x - (k ? path[k - 1] : from).x, q.y - (k ? path[k - 1] : from).y), 0);
      walkers.push({ el, sp, path, at: { ...from }, wait: i * 0.35, speed: Math.max(SPEED * 0.7, len / 3.2), face: sp.face, walked: 0 });
      el.classList.add('arriving', 'walking', 'hush'); // the bubble fades in once they're there
      el.style.opacity = '0'; // they fade in over their first steps
      vpos.set(el, { ...from });
    });
    for (const w of walkers) placeVisitor(w.el, w.at, w.face);
  }
  const hideVisitor = new Map(visitors.map((el) => [el, behind(el, standing, { w: 24, h: 24, under: 1 })]));
  for (const [el, hide] of hideVisitor) hide(vpos.get(el).x, vpos.get(el).y);
  if (visitors.length) markArrived(data.kid, data.today);
  section.dataset.arrive = walkers.length ? 'walking' : 'no';
  const stepArrivals = (dt) => {
    for (let i = walkers.length - 1; i >= 0; i -= 1) {
      const w = walkers[i];
      if (w.wait > 0) { w.wait -= dt; continue; }
      let step = w.speed * dt;
      w.walked += step;
      while (step > 0 && w.path.length) {
        const t = w.path[0];
        const dx = t.x - w.at.x; const dy = t.y - w.at.y; const d = Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.5) w.face = dx > 0 ? 1 : -1;
        if (d <= step) { w.at.x = t.x; w.at.y = t.y; w.path.shift(); step -= d; } else { w.at.x += (dx / d) * step; w.at.y += (dy / d) * step; step = 0; }
      }
      if (!w.path.length) {
        // there: facing the way they stand all day, and talking as before
        w.at = { x: w.sp.x, y: w.sp.y };
        w.face = w.sp.face;
        w.el.classList.remove('arriving', 'walking');
        w.el.style.opacity = '';
        walkers.splice(i, 1);
        if (!walkers.length) section.dataset.arrive = 'done';
      }
      vpos.set(w.el, { x: w.at.x, y: w.at.y });
      placeVisitor(w.el, w.at, w.face);
      hideVisitor.get(w.el)(Number(w.at.x.toFixed(1)), Number(w.at.y.toFixed(1))); // (as placeVisitor puts it)
      if (w.path.length) { const o = String(Math.min(1, w.walked / 12).toFixed(2)); if (w.el.style.opacity !== o) w.el.style.opacity = o; }
    }
  };

  // ---- taps ----
  view.addEventListener('click', (e) => {
    if (e.target.closest('.v-dialog')) return;
    // the Cheer button in a visitor's bubble is the app's
    if (e.target.closest('.v-visitor [data-action]')) return;
    e.stopPropagation();
    // a tap on the kid's own buddy: a move (or a giggle), as on the map
    if (e.target.closest('.v-buddy')) { handlers.onBuddy?.(buddyEl); return; }
    const vis = e.target.closest('.v-visitor');
    if (vis) { handlers.sound?.('tap'); goVisitor(vis); return; }
    const area = e.target.closest('.v-area.tap');
    if (area) {
      const a = data.areas.find((z) => Math.abs(z.x - parseFloat(area.style.left)) < 1);
      handlers.sound?.('tap');
      if (a) walkTo(a.x + a.w / 2, a.y + a.h + 12, { visitor: area, x: a.x + a.w / 2 });
      return;
    }
    const lmEl = e.target.closest('.v-landmark');
    if (lmEl && lm) { handlers.sound?.('tap'); walkTo(lm.stand.x, lm.stand.y, { landmark: lmEl }); return; }
    const arrow = e.target.closest('.v-arrow');
    if (arrow) {
      handlers.sound?.('tap');
      if (arrow.dataset.vid === 'chest') goChest(); else if (arrow.dataset.vid === 'shop') goShop();
      else if (arrow.dataset.vid === 'home') walkTo(L.start.x, L.start.y, { home: true });
      else goTalk(personById(arrow.dataset.vid));
      return;
    }
    if (e.target.closest('.villager.keeper')) { handlers.sound?.('tap'); goShop(); return; }
    const who = e.target.closest('.villager');
    if (who) { handlers.sound?.('tap'); goTalk(personById(who.dataset.vid)); return; }
    if (e.target.closest('.v-chest')) { goChest(); return; }
    if (e.target.closest('.v-home')) { handlers.sound?.('tap'); walkTo(L.start.x, L.start.y, { home: true }); return; }
    if (e.target.closest('.v-garden, .v-plot')) { handlers.sound?.('tap'); goGarden(); return; }
    if (e.target.closest('.v-bakery') && L.bakery) { handlers.sound?.('tap'); walkTo(L.bakery.door.x, L.bakery.door.y, { bakery: true }); return; }
    if (e.target.closest('.v-craft') && L.craft) { handlers.sound?.('tap'); walkTo(L.craft.door.x, L.craft.door.y, { craft: true }); return; }
    if (e.target.closest('.v-music') && L.music) { handlers.sound?.('tap'); walkTo(L.music.door.x, L.music.door.y, { music: true }); return; }
    if (!dialog.hidden) { closeDialog(); return; }
    const r = view.getBoundingClientRect();
    const x = (e.clientX - r.left) / S + cam.x;
    const y = (e.clientY - r.top) / S + cam.y;
    targetEl.style.left = `${x}px`; targetEl.style.top = `${y}px`;
    targetEl.hidden = false;
    targetEl.classList.remove('pop'); void targetEl.offsetWidth; targetEl.classList.add('pop');
    walkTo(x, y);
  });

  // ---- arrows to quests off screen ----
  // arrows point to the villagers of the first part of the day that still has quests (morning, then after school)
  // the kid's house counts as a morning stop while its chores (bed, teeth, floor) are left
  const homeStop = data.home ? { id: 'home', x: L.home.x + L.home.w / 2, y: L.home.y + L.home.h - 38, period: 'morning', icon: data.home.icon, now: data.home.now } : null;
  const openFolk = () => {
    const left = people.filter((p) => p.period !== 'exercise' && p.tasks.some((t) => t.st === 'todo' || t.st === 'current'))
      .map((p) => ({ id: p.id, x: p.x, y: p.y - 22, period: p.period, icon: activeQuest(p.tasks).icon, now: p.tasks.some((t) => t.st === 'current') }));
    if (homeStop) left.unshift(homeStop);
    // with a plan, only the plan's next step gets an arrow
    if (data.planned) return left.filter((p) => p.now);
    const am = left.filter((p) => p.period === 'morning');
    return am.length ? am : left;
  };
  // arrow buttons are kept and moved (not redrawn), so a tap lands even while the view slides
  const arrowEls = new Map();
  const drawArrows = () => {
    const list = openFolk();
    if (!list.length && data.chest.ready) list.push({ id: 'chest', x: L.chest.x, y: L.chest.y - 10, pic: 'gift' });
    // all done, chest opened: the shop is open
    else if (!list.length && data.shop.open && L.shop && !data.chest.ready) list.push({ id: 'shop', x: L.shop.x, y: L.shop.y - 22, pic: 'shirt' });
    const shown = new Set();
    // the HUD sits in the corners and along the top: arrows keep out of its way (measured in measure())
    const spots = arrowSpots(list.map((q) => ({ ...q, sx: (q.x - cam.x) * S, sy: (q.y - cam.y) * S })), vw, vh, bands);
    for (const q of spots) {
      let el = arrowEls.get(q.id);
      if (!el) {
        el = document.createElement('button');
        el.className = `v-arrow${q.now ? ' now' : ''}`;
        el.dataset.vid = q.id;
        el.setAttribute('aria-label', 'Go to a quest');
        el.innerHTML = `<span class="v-arrow-tip"></span><span class="v-arrow-icon">${q.pic ? icon(q.pic) : esc(q.icon)}</span>`;
        arrows.append(el);
        arrowEls.set(q.id, el);
      }
      el.style.left = `${q.left}px`;
      el.style.top = `${q.top}px`;
      el.firstChild.style.transform = `rotate(${q.angle}deg)`;
      shown.add(q.id);
    }
    for (const [id, el] of arrowEls) if (!shown.has(id)) { el.remove(); arrowEls.delete(id); }
    placeBubbles(spots);
  };

  // ---- the visitors' speech bubbles: never under the HUD or the arrows ----
  // Each bubble stays inside the arrows' band along the edges and under the HUD's top row, and off
  // the HUD's buttons: over the visitor's head, nudged up or sideways, or else under its feet. A
  // bubble that fits nowhere (or whose visitor is off screen) keeps quiet for now. Its size is
  // measured once per text (no layout per frame); the arrows never come inside that band.
  const bubbleSize = new WeakMap();
  const sizeOf = (bub) => {
    const text = bub.textContent;
    let z = bubbleSize.get(bub);
    if (!z || z.text !== text) { z = { text, w: bub.offsetWidth, h: bub.offsetHeight }; bubbleSize.set(bub, z); }
    return z;
  };
  // the signs, as boxes in village pixels (measured once, here), so bubbles keep off them and a sign
  // cut off by the view's edge, or under an arrow, waits out of sight
  const signs = [...section.querySelectorAll('.v-label.period, .v-label.home-label, .v-garden')].map((el) => {
    const [x, y, w, h] = signBox(el);
    return { el, x, y, w, h, period: el.classList.contains('period') };
  });
  const tagSize = new WeakMap();
  const arrowHit = (arrowsAt, x, y, w, h) => arrowsAt.some((a) => x < a.left + 27 && x + w > a.left - 27 && y < a.top + 27 && y + h > a.top - 27);
  const placeBubbles = (arrowsAt = []) => {
    if (!vw) return;
    // signs: screen boxes from sums only
    const signAt = signs.map((g) => ({ g, x: (g.x - cam.x) * S, y: (g.y - cam.y) * S, w: g.w * S, h: g.h * S }));
    for (const { g, x, y, w, h } of signAt) {
      // the "Morning quests" signs fade when the edge cuts them; any sign fades under an arrow
      const cut = (a, b, n) => (a < 0 && b > 0) || (a < n && b > n);
      const off = (g.period && (cut(x, x + w, vw) || cut(y, y + h, vh))) || arrowHit(arrowsAt, x, y, w, h);
      if (g.el.classList.contains('v-off') !== off) g.el.classList.toggle('v-off', off);
    }
    if (!visitors.length) return;
    const safe = { l: ARROW_BAND, r: vw - ARROW_BAND, t: Math.max(ARROW_BAND, bands.top + ARROW_BAND), b: vh - ARROW_BAND };
    const avoid = [...bands.boxes, ...signAt.filter((a) => a.x + a.w > 0 && a.x < vw && a.y + a.h > 0 && a.y < vh).map((a) => ({ x: a.x - 2, y: a.y - 2, w: a.w + 4, h: a.h + 4 }))];
    for (const el of visitors) {
      const sp = vpos.get(el);
      const bub = el.querySelector('.visitor-bubble');
      if (!sp || !bub) continue;
      // a name tag an arrow or a HUD button would cover keeps out of sight meanwhile
      const tag = el.querySelector('.visitor-name');
      if (tag) {
        let tz = tagSize.get(tag);
        if (!tz) { tz = { w: tag.offsetWidth || 20, h: tag.offsetHeight || 7 }; tagSize.set(tag, tz); }
        const tx = (sp.x - tz.w / 2 - cam.x) * S; const ty = (sp.y + 1 - cam.y) * S;
        const tw = tz.w * S; const th = tz.h * S;
        const hid = arrowHit(arrowsAt, tx, ty, tw, th) || bands.boxes.some((b) => tx < b.x + b.w && tx + tw > b.x && ty < b.y + b.h && ty + th > b.y);
        if (el.classList.contains('tag-hush') !== hid) el.classList.toggle('tag-hush', hid);
      }
      if (el.classList.contains('arriving')) continue;
      const { w, h } = sizeOf(bub);
      // in village pixels: the bubble's left and top over the head (see .v-visitor in village.css), and under the name
      const left = sp.x - w / 2; const top = sp.y - 23 - 3 - h; const under = sp.y + 10;
      const sx = (sp.x - cam.x) * S; const head = (sp.y - 14 - cam.y) * S;
      const seen = sx > 0 && sx < vw && head > 0 && head < vh;
      const at = seen && w ? bubbleSpot({ cx: sx, top: (top - cam.y) * S, below: (under - cam.y) * S, w: w * S, h: h * S }, safe, avoid, Math.max(60, h * S * 1.5)) : null;
      if (el.classList.contains('hush') !== !at) el.classList.toggle('hush', !at);
      if (!at) continue;
      if (el.classList.contains('below') !== at.below) el.classList.toggle('below', at.below);
      const dx = Math.round(at.x) / S + cam.x - left;
      const dy = Math.round(at.y) / S + cam.y - top;
      const tail = Math.max(3, Math.min(w - 3, sp.x - (left + dx)));
      const tr = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
      if (bub.kqAt !== tr) { bub.kqAt = tr; bub.style.translate = tr; }
      const tv = `${tail.toFixed(1)}px`;
      if (bub.kqTail !== tv) { bub.kqTail = tv; bub.style.setProperty('--tail', tv); }
    }
  };

  // ---- the loop ----
  const artEl = section.querySelector('.v-landmark canvas.v-art');
  // at night the landmark draws by day on a canvas of its own, copied over in the night's colors
  const artOff = artEl && lm?.art && se.night ? Object.assign(document.createElement('canvas'), { width: artEl.width, height: artEl.height }) : null;
  if (artEl && lm?.art && LANDMARK_ART[lm.art].seasons) seasonArt(artOff || artEl, se, L.id);
  const artDraw = artEl && lm?.art ? LANDMARK_ART[lm.art].start(artOff || artEl, artEl.parentElement, se) : null;
  let artDirty = true;
  if (artOff) {
    // copied over only when the landmark drew something new (most frames it doesn't)
    const actx = artOff.getContext('2d');
    for (const k of ['clearRect', 'fillRect', 'drawImage', 'putImageData', 'fill', 'stroke']) { const f = actx[k]; actx[k] = function drew(...a) { artDirty = true; return f.apply(this, a); }; }
  }
  const artNight = () => { if (artDirty) { artDirty = false; nightPixels(artOff, artEl, nightSpec(L.id).m); } };
  const artStep = artOff ? (now) => { artDraw?.(now); artNight(); } : artDraw;
  if (artOff) artNight();
  let last = performance.now();
  const tick = (now) => {
    if (!section.isConnected) { mem.x = me.x; mem.y = me.y; mem.cam = cam; mem.S = S; mem.face = me.face; window.removeEventListener('resize', onResize); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (me.path.length) {
      let step = SPEED * dt * (me.goal?.flee ? 1.4 : 1);
      while (step > 0 && me.path.length) {
        const t = me.path[0];
        const dx = t.x - me.x; const dy = t.y - me.y; const d = Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.5) me.face = dx > 0 ? 1 : -1;
        if (d <= step) { me.x = t.x; me.y = t.y; me.path.shift(); step -= d; } else { me.x += (dx / d) * step; me.y += (dy / d) * step; step = 0; }
      }
      if (!me.path.length) arrive();
    }
    // they wait while a pop-up (a start-of-day one) is over the village, so the kid sees them come
    if (walkers.length && !popupOpen()) stepArrivals(dt);
    const t = camTarget();
    const k = Math.min(1, dt * 5);
    cam.x += (t.x - cam.x) * k; cam.y += (t.y - cam.y) * k;
    mem.x = me.x; mem.y = me.y; mem.cam = cam; mem.S = S; mem.face = me.face;
    mem.path = me.path; mem.goal = me.goal; mem.at = Date.now();
    place();
    drawArrows();
    artStep?.(now);
    requestAnimationFrame(tick);
  };
  // removed with the screen (tick stops then too), so redraws don't pile up listeners
  const onResize = () => { if (section.isConnected) { measure(); if (!dialog.hidden) talk.top = dialog.offsetTop; } else window.removeEventListener('resize', onResize); };
  window.addEventListener('resize', onResize, { passive: true });
  startLife(section, L, data, people, {
    night: se.night ? nightSpec(L.id).m : null, // the critters in the night's colors (maplife.js)
    host: view,
    buddy: () => ({ x: me.x, y: me.y }),
    flee,
    // the map's moving things can take the buddy along (the Wild West's train ride and its mine)
    act: {
      walk: (x, y, done) => walkTo(x, y, { life: done }),
      put: (x, y, face) => { me.path = []; me.goal = null; me.x = x; me.y = y; if (face) me.face = face; buddyEl.classList.remove('walking'); },
      run: (x, y) => {
        me.path = findPath(grid, me, { x, y });
        me.goal = { flee: true, resume: null };
        buddyEl.classList.add('walking', 'scared');
        if (!me.path.length) arrive();
      },
      look: (cls, on) => { if (buddyEl.classList.contains(cls) !== !!on) buddyEl.classList.toggle(cls, !!on); },
    },
    view: () => ({ top: cam.y, bottom: cam.y + vh / S, left: cam.x, right: cam.x + vw / S }),
    toMap: (e) => { const r = world.getBoundingClientRect(); return { x: (e.clientX - r.left) / S, y: (e.clientY - r.top) / S }; },
  });
  // the land's own small motions: glints on the water, smoke from the chimneys, stars that flare
  startAmbient({ L, land: dressed.land, beyond: dressed.beyond, night: dressed.night, smoke: landCache.smoke, areas: data.areas, season: se, after: fringe, view: () => ({ top: cam.y, bottom: cam.y + vh / S }) });
  // the family's trees and flowers, and the critters they bring
  bloomPaint = mountBloom(section, L, data, canvas, se, { host: view, toMap: (e) => { const r = world.getBoundingClientRect(); return { x: (e.clientX - r.left) / S, y: (e.clientY - r.top) / S }; } });
  // the land and its top strip stay on the screen (pixelkit.js keepShown): a photo of each lies
  // under it, and they are painted again when wiped and whenever the app comes back to the front
  keepShown([{ c: canvas, place: `left:0;top:0;width:${W}px;height:${H}px` }, { c: fringe, place: fringe.style.cssText }], repaint, { alive: () => section.isConnected });
  // the season's weather, above everything in the world
  mountWeather(world, { season: se, mapId: L.id, W, H, z: 9500 });
  // what the landmark's show leaves behind (linger.js): on while the kid stays outside today
  let linger = null;
  const lingerOpts = (since) => ({ theme: L.id, W, H, L, lm, night: Boolean(dressed.night), dayLand: landCache.canvas, blocks: [...dressed.blocks, ...Object.values(data.spots).map((p) => [p.x - 7, p.y - 8, 14, 10]), ...(lm ? [landmarkBlock(lm)] : [])], since, view: () => ({ top: cam.y, bottom: cam.y + vh / S, left: cam.x, right: cam.x + vw / S }), buddy: () => ({ x: me.x, y: me.y }) });
  section.startLinger = () => { linger?.stop(); linger = mountLinger(world, lingerOpts(0)); };
  const lasting = lingerFor(data.kid, L.id);
  if (lasting) linger = mountLinger(world, lingerOpts(Date.now() - lasting.at));
  place();
  requestAnimationFrame(tick);
  // a talk box that was up when the village was drawn again stays up, till the kid closes it
  const kept = keptTalk(mem);
  if (kept) open(...kept.args, true);
  // the Today list sent the buddy here from indoors: off to that quest
  const pending = goals.get(data.kid);
  if (pending) {
    goals.delete(data.kid);
    if (pending.home) goHome(); else section.goTask(pending.task);
  }

  // a quest that just got done: the villager cheers and says thanks; one sent to a parent waits
  for (const p of people) {
    let changed = null;
    for (const q of p.tasks) {
      const was = mem.seen[q.id];
      if (was && was !== q.st && (q.st === 'done' || q.st === 'pending')) changed = q.st;
      mem.seen[q.id] = q.st;
    }
    if (changed === 'done') {
      const el = els.get(p.id);
      el.classList.add('cheer');
      setTimeout(() => el.classList.remove('cheer'), 2400);
      mem.owed = { pid: p.id, mode: 'thanks', at: Date.now() + 500 };
    } else if (changed === 'pending') mem.owed = { pid: p.id, mode: 'pending', at: Date.now() + 300 };
  }
  // the words are owed to the kid until said: if the village is drawn again first (the family's
  // copy of the save coming back), the new village says them instead of the old one
  const owed = mem.owed;
  if (owed && Date.now() - owed.at > 3000) mem.owed = null;
  else if (owed) {
    setTimeout(() => {
      if (!section.isConnected || mem.owed !== owed) return;
      mem.owed = null;
      const p = personById(owed.pid);
      if (p) say(p, owed.mode);
    }, Math.max(0, owed.at - Date.now()));
  }
}
