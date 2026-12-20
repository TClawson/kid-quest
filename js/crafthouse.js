// The Craft House, inside: a walkable workshop in the village world, like the music house
// (musichouse.js). The kid's badges for finished guides hang on its badge wall (craftart.js). It stands in every village from the first day. The kid taps to walk the
// buddy round it; walking up to a spot uses it. The guide shelf (craftguides.js), the page rack
// (craftrack.js), the come-alive camera (craftlens.js) and the back door to the nature preserve
// (craftpreserve.js) open their own screens; every other spot still says it opens soon. Their own
// screens come later (the workbench, the Maker's Book and the shelf of things made).
// The door in the front wall leads back out to the village, in front of the Craft House.

import { CROOM, paintCraftRoom, paintBadges } from './craftart.js';
import { walkRoom } from './roomwalk.js';
import { pixelBuffer, keptCanvas, lostCanvas, keepShown } from './pixelkit.js';
import { keptTalk } from './village.js';
import { MATERIALS, jar, matIcon } from './craftmats.js';
import { icon } from './iconart.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const R = CROOM;

// what each spot is called, its little sign, and what it says while it is still to come
export const STATIONS = {
  rack: { name: 'Coloring pages', tag: '🖍️ Pages', soon: 'New coloring pages are coming soon. Get your crayons ready!' },
  lens: { name: 'Come-alive camera', tag: '📷 Camera', soon: 'Soon this camera will bring your colored animals to life!' },
  bench: { name: 'Workbench', tag: '🔧 Workbench', soon: 'The workbench opens soon. You will make real things here!' },
  guides: { name: 'Guide shelf', tag: '📚 Guides', soon: 'How-to guides are coming soon. Knots, paper and more!' },
  book: { name: "Maker's Book", tag: "📖 Maker's Book", soon: "The Maker's Book opens soon. It will keep everything you make." },
  shelf: { name: 'Things made', tag: '🏆 Things made', soon: 'This shelf is waiting for the first thing you make!' },
  gate: { name: 'Back door', tag: '🌿 Preserve', soon: 'The nature preserve opens soon. Your colored animals will live here.' },
};

/**
 * The Craft House for a kid. m: {
 *   kidId, kidName, buddy: live buddy markup,
 *   making: { open, left, waiting }, play: { open, left, waiting }: craftrules.js makingOpen and
 *     preserveOpen (for the stations' screens to come),
 *   quests: quests left outside (for the door sign),
 *   hud: markup laid over a corner of the room (the Today button), or '',
 *   badges: the kid's badges for the wall (craftguides.js guideBadges), or none,
 * }
 */
export function craftHouseHtml(m) {
  const badges = m.badges || [];
  const data = { kid: m.kidId, name: m.kidName, making: m.making || { open: true, left: 0 }, play: m.play || { open: false, left: 0 }, badges };
  return `
    <section class="house craft-house" data-kid="${esc(m.kidId)}" data-badges="${badges.length}" data-gold="${badges.filter((b) => b.ok).length}" data-c="${esc(JSON.stringify(data))}">
      <div class="village-view house-view">
        <div class="village-world" style="width:${R.W}px;height:${R.H}px">
          <canvas class="house-room" width="${R.W}" height="${R.H}" aria-hidden="true"></canvas>
          <canvas class="c-life" width="${R.W}" height="${R.H}" aria-hidden="true"></canvas>
          ${Object.entries(STATIONS).map(([id, s]) => `<button class="h-spot c-station" data-spot="${id}" aria-label="${esc(s.name)}"><span class="h-tag">${esc(s.tag)}</span></button>`).join('')}
          <button class="h-spot" data-spot="door" style="left:${R.door.x - 4}px;top:${R.floorBottom - 16}px;width:${R.door.w + 8}px;height:26px" aria-label="Go outside"><span class="h-tag out">⬇ Outside${m.quests ? ` · ${m.quests} ${m.quests === 1 ? 'quest' : 'quests'}` : ''}</span></button>
          <div class="v-buddy" style="z-index:100"><div class="v-flip">${m.buddy}</div></div>
          <span class="v-target" hidden></span>
        </div>
        <div class="h-sign">🎨 Craft House</div>
        <div class="v-dialog" hidden></div>
      </div>
      ${m.hud || ''}
    </section>`;
}

/**
 * The kid's jars, one per material (craftmats.js), each with its count. A material whose squad comes
 * later is a covered jar at the end of the shelf: no picture, no name.
 */
export function jarShelfHtml(kid) {
  const shelf = [...MATERIALS.filter((m) => !m.later), ...MATERIALS.filter((m) => m.later)];
  return `<div class="jar-shelf">${shelf.map((m) => (m.later
    ? '<div class="jar later" aria-label="A covered jar"><span class="jar-cover" aria-hidden="true">?</span><small>Later</small></div>'
    : `<div class="jar${jar(kid, m.id) ? '' : ' empty'}" data-mat="${m.id}">${icon(matIcon(m.id))}<b>${jar(kid, m.id)}</b><small>${esc(m.name)}</small></div>`)).join('')}</div>`;
}

/** The workbench while it is still to come: the kid's jars so far, and where materials come from. */
export function benchSoonHtml(kid) {
  return `
    <h2>🔧 Workbench</h2>
    <p class="muted">Your jars</p>
    ${jarShelfHtml(kid)}
    <p>The workbench opens soon. You will put materials together here to make real things! Every game you play might find a material for your jars, and some maps hide a special one of their own.</p>
    <button class="btn" data-action="modal-close">OK!</button>`;
}

// Per kid, while the app is open: where the buddy stands in the Craft House.
const memory = new Map();

/** The buddy just came in through the door (instead of wherever it was). */
export function cameInCraft(kidId) { memory.set(kidId, { entering: true }); }

/**
 * Starts every Craft House inside root. handlers: {
 *   onStation(id): a spot was used; true when it opened its own screen (the guide shelf, the page rack,
 *     the come-alive camera, the back door),
 *     otherwise the spot says it opens soon,
 *   onExit(): the buddy went out the door, sound(name),
 * }
 */
export function mountCraftHouses(root, handlers) {
  root.querySelectorAll('.craft-house:not([data-live])').forEach((section) => mount(section, handlers));
}

let roomCache = null;
function room(doc) {
  // kept in memory, and painted again if the phone dropped it (pixelkit.js keptCanvas, lostCanvas)
  if (!roomCache || [roomCache.canvas, ...roomCache.res.pieces.map((p) => p.canvas)].some(lostCanvas)) {
    const canvas = keptCanvas();
    roomCache = { canvas, res: paintCraftRoom(canvas) };
  }
  return roomCache;
}

function mount(section, handlers) {
  section.dataset.live = '1';
  const data = JSON.parse(section.dataset.c);
  const doc = section.ownerDocument;
  const world = section.querySelector('.village-world');
  const buddyEl = section.querySelector('.v-buddy');
  const dialog = section.querySelector('.v-dialog');
  const { canvas, res } = room(doc);
  const roomEl = section.querySelector('.house-room');
  const roomCtx = roomEl.getContext('2d', { willReadFrequently: true }); // kept in memory, not on the GPU
  roomCtx.drawImage(canvas, 0, 0);
  // the kid's own badges, sewn on the badge wall (the room itself is painted once for every kid)
  let badges = null;
  if (data.badges?.length) {
    const sewn = pixelBuffer(R.W, R.H);
    paintBadges(sewn.px, data.badges, res.slots.badges);
    badges = keptCanvas(R.W, R.H);
    sewn.put(badges.getContext('2d'));
    roomCtx.drawImage(badges, 0, 0);
  }
  // the room stays on the screen (pixelkit.js keepShown, as in the village): 2026-12-16 it went
  // blank on Esther's phone, just before the village did
  keepShown([{ c: roomEl, place: `left:0;top:0;width:${R.W}px;height:${R.H}px;z-index:0` }], () => {
    roomCtx.clearRect(0, 0, R.W, R.H); roomCtx.drawImage(room(doc).canvas, 0, 0);
    if (badges) roomCtx.drawImage(badges, 0, 0);
  }, { alive: () => section.isConnected });

  // the spots' tappable boxes and the pieces standing on the floor
  for (const el of section.querySelectorAll('.c-station')) {
    const [x, y, w, h] = res.hot[el.dataset.spot];
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
  }
  const animated = [];
  for (const p of res.pieces) {
    const c = doc.createElement('canvas');
    c.width = p.canvas.width; c.height = p.canvas.height;
    c.getContext('2d').drawImage(p.canvas, 0, 0);
    c.className = 'h-piece';
    c.style.cssText = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;z-index:${p.foot}`;
    world.insertBefore(c, buddyEl);
    if (p.anim) animated.push({ p, ctx: c.getContext('2d'), buf: pixelBuffer(p.w, p.h) });
  }
  // what moves (about 12 times a second): on the layer over the room, dust in the sunbeam and the
  // garden beyond the back door; on the pieces' own canvases, the printer, the lens, the book
  const lifeCtx = section.querySelector('.c-life').getContext('2d');
  const lifeBuf = pixelBuffer(R.W, R.H);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let lastLife = -1;
  const drawLife = (now) => {
    if (lastLife >= 0 && (now - lastLife < 80 || still)) return;
    lastLife = now;
    const t = now / 1000;
    lifeBuf.data.fill(0);
    res.life(lifeBuf.px, t);
    lifeBuf.put(lifeCtx);
    for (const a of animated) {
      a.buf.data.set(a.p.base);
      a.p.anim((x, y, c) => a.buf.px(x + a.p.pad, y + a.p.pad, c), t);
      a.buf.put(a.ctx);
    }
  };

  const mem = memory.get(data.kid) || {};
  memory.set(data.kid, mem);

  // ---- talking ----
  const closeDialog = () => { dialog.hidden = true; dialog.innerHTML = ''; section.classList.remove('talking'); mem.talk = null; };
  // quiet: the same box again after a redraw (see keptTalk in village.js)
  const say = (who, text, buttons = '<button class="btn" data-c="bye">OK!</button>', quiet = false) => {
    dialog.innerHTML = `<div class="v-talk"><b class="v-name">${esc(who)}</b><p class="v-text">${esc(text)}</p><div class="v-buttons">${buttons}</div></div>`;
    dialog.hidden = false;
    section.classList.add('talking');
    mem.talk = { box: dialog, args: [who, text, buttons] };
    if (!quiet) handlers.sound?.('talk');
  };
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    e.stopPropagation();
    closeDialog();
  });

  // a spot: one with its own screen opens it (onStation answers true: the guide shelf, the rack, the camera, the back door); the
  // others say they open soon, for now (their screens come in later steps)
  const useStation = (id) => {
    const s = STATIONS[id];
    if (!s) return;
    if (handlers.onStation?.(id)) return;
    say(s.name, s.soon);
  };

  if (mem.entering || mem.x == null) {
    // in through the door: a step in from the doorway
    Object.assign(mem, { ...res.spots.wake, face: 1, cam: null, path: [], goal: null });
    if (mem.entering) {
      buddyEl.classList.add('coming-in');
      setTimeout(() => buddyEl.classList.remove('coming-in'), 450);
    }
    mem.entering = false;
  }

  const tags = [...section.querySelectorAll('.c-station')].map((el) => ({ el, at: res.spots[el.dataset.spot] }));
  const walker = walkRoom({
    section, W: R.W, H: R.H, mem,
    obstacles: [
      [0, 0, R.W, R.floorTop + 4], [0, 0, 7, R.H], [R.W - 7, 0, 7, R.H],
      [0, R.floorBottom - 1, R.door.x, 20], [R.door.x + R.door.w, R.floorBottom - 1, R.W, 20],
      ...res.blocks,
    ],
    talking: () => !dialog.hidden,
    onArrive: (goal) => {
      if (!goal) return;
      if (goal.use === 'door') {
        buddyEl.classList.add('going-out');
        handlers.sound?.('tap');
        setTimeout(() => handlers.onExit?.(), 380);
      } else if (goal.use) useStation(goal.use);
    },
    onTick: (me, now) => {
      for (const g of tags) g.el.classList.toggle('near', Math.hypot(me.x - g.at.x, me.y - g.at.y) < 40);
      drawLife(now);
    },
  });

  const go = (id) => {
    closeDialog();
    const spot = res.spots[id];
    walker.go(spot, { use: id, face: spot.face || (id === 'door' ? 1 : undefined) });
  };
  section.querySelector('.village-view').addEventListener('click', (e) => {
    if (e.target.closest('.v-dialog')) return;
    e.stopPropagation();
    const sp = e.target.closest('.h-spot');
    if (sp) { handlers.sound?.('tap'); go(sp.dataset.spot); return; }
    if (!dialog.hidden) { closeDialog(); return; }
    walker.floorTap(e);
  });
  drawLife(performance.now());
  // a talk box that was up when the Craft House was drawn again stays up, till the kid closes it
  const kept = keptTalk(mem);
  if (kept) say(...kept.args, true);
}
