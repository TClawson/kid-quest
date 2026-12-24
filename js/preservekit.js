// What the two living places behind the Craft House's back door share: Oak Hollow (craftpreserve.js) and
// Coral Cove (cove.js). The kid's living pictures as puppets at their size, the homes' pictures, bedtime, the seed of
// an animal's mind, the portrait card, and the little icons of the "Everyone" button.

import { ui, render, today } from './ctx.js';
import { pageFor } from './craftpages.js';
import { PAPER, INK } from './craftpage.js';
import { CRAFT_LOOK, hollowLong, homeLong } from './craftrules.js';
import { homeFrames } from './craftrig.js';
import { doorFrame, doorOpening, insideOutline, ghostShape } from './preservehome.js';
import { opaqueBox } from './preservestrip.js';
import { loadArt, heldArt } from './craftstore.js';
import { lookFor, extrasOf, sinceLine } from './craftalive.js';
import { livePuppet, playStrip, pixelCanvas, signRgba } from './craftshow.js';
import { spriteRgba } from './pagescan.js';
import { isNightAt } from './nightfx.js';
import { sounds } from './fx.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const win = globalThis.window;

const denverHour = (date) => {
  try { return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', hour: 'numeric', hourCycle: 'h23' }).format(date)); } catch { return date.getHours(); }
};

/** Bedtime in the preserve: from 8 PM in Denver until sunrise. */
export function bedtime(date = new Date()) {
  const h = denverHour(date);
  return h >= 20 || (h < 12 && isNightAt(date));
}

/** A brain's seed for a kid's page: the same for the same salt, so a visit can be replayed. */
export function brainSeed(kidId, pageId, salt = 0) {
  let h = 2166136261 ^ salt;
  for (const ch of `${kidId}|${pageId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return 1 + ((h >>> 0) % 99991);
}

// ---------- the pictures ----------

const asking = new Set();
const puppets = new Map();   // kid, page, revision and look to { live, extras, t }

/** Does this device hold the kid's picture of a page? true, null (no) or undefined (being looked for: drawn again once known). */
export function artHere(kid, id) {
  const row = heldArt(kid.id, id);
  if (row !== undefined) return row ? true : null;
  const key = `${kid.id}|${id}`;
  if (!asking.has(key)) { asking.add(key); loadArt(kid.id, id).finally(() => { asking.delete(key); if (ui.view === 'preserve') render(); }); }
  return undefined;
}

/** The kid's living picture of a page as a puppet at its size there, kept: { look, live, extras, t }, or null when this device does not hold it. */
export function puppetOf(kid, id) {
  const row = heldArt(kid.id, id); if (!row) return null;
  const key = `${kid.id}|${id}|${row.rev}|${CRAFT_LOOK}`;
  if (!puppets.has(key)) {
    const t = pageFor(id, row.doc.n); let set = null;
    try { const look = lookFor(row.doc, t); set = { look, live: livePuppet(look, t, hollowLong(t)), extras: extrasOf(row.doc), t }; } catch { set = null; }
    puppets.set(key, set);
  }
  return puppets.get(key);
}

export const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export function frameCanvas(f) { const cv = canvasOf(f.w, f.h); cv.getContext('2d').putImageData(new ImageData(f.data, f.w, f.h), 0, 0); return cv; }
/** A small canvas painted through put at its own pixels, shown `k` CSS px a pixel. */
export function spriteCanvas(w, h, paint, k) {
  const cv = canvasOf(w, h); const g = cv.getContext('2d');
  paint((x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); });
  Object.assign(cv.style, { width: `${w * k}px`, height: `${h * k}px` });
  return cv;
}

/** The "see everyone" button's icon: a little wide picture of the place, its top and its ground, with three animals in it. */
export const allIcon = (top, ground, animals) => (put) => {
  const ink = '#4a3d5c';
  for (let y = 0; y < 9; y += 1) for (let x = 0; x < 13; x += 1) put(x, y, x === 0 || y === 0 || x === 12 || y === 8 ? ink : y < 5 ? top : ground);
  for (const [x, y, c] of [[3, 5, animals[0]], [6, 4, animals[1]], [9, 5, animals[2]]]) { put(x, y, c); put(x + 1, y, c); put(x, y + 1, c); put(x + 1, y + 1, c); }
};
/** The "Back" button's icon: an arrow pointing left, in the button's ink. */
export function paintBackIcon(put) {
  const ink = '#4a3d5c';
  for (const [x, y] of [[4, 1], [3, 2], [2, 3], [1, 4], [2, 5], [3, 6], [4, 7]]) { put(x, y, ink); put(x + 1, y, ink); }
  for (let x = 3; x <= 11; x += 1) { put(x, 4, ink); if (x > 4) { put(x, 3, ink); put(x, 5, ink); } }
}

// ---------- the homes ----------

const INK_RGB = [1, 3, 5].map((i) => parseInt(INK.slice(i, i + 2), 16));
const homeArt = new Map();   // kid, page, revision (or the ghost) to { cv, front, box }
/** A home's picture for the panel, h { id, look }: 'color' (from the kept picture) or the dashed ghost of its outline: { cv, front, box, door, open, solid }, kept; null when it cannot be made. */
export function homePicture(kid, h) {
  const row = h.look === 'color' ? heldArt(kid.id, h.id) : null;
  const key = row ? `${kid.id}|${h.id}|${row.rev}|${CRAFT_LOOK}` : `ghost|${h.id}`;
  if (homeArt.has(key)) return homeArt.get(key);
  let art = null;
  try {
    if (row) {
      const t = pageFor(h.id, row.doc.n); const f = homeFrames(lookFor(row.doc, t), t, homeLong(t));
      const layers = [f.back, f.front].filter(Boolean);
      const hole = doorOpening(t, homeLong(t)); const open = hole && f.back ? insideOutline(hole, f.back, INK_RGB) : hole;   // whoever is in the doorway stands inside its outline
      art = { cv: f.back && frameCanvas(f.back), front: f.front && frameCanvas(f.front), box: opaqueBox(layers), door: f.door, open, solid: solidOf(layers) };
    } else art = ghostOf(pageFor(h.id));
  } catch { art = null; }
  homeArt.set(key, art);
  return art;
}

/** Which pixels of a home's picture are opaque: { w, h, on } (1 a pixel), from its layers. */
function solidOf(layers) {
  const { w, h } = layers[0]; const on = new Uint8Array(w * h);
  for (const f of layers) for (let j = 0; j < on.length; j += 1) if (f.data[4 * j + 3]) on[j] = 1;
  return { w, h, on };
}

/** The page's shape at its size there (preservehome.js ghostShape: thin parts close together are one mass): a pale paper-white fill, its outline in dashes of paper white, each with a dark pixel under it so it reads on light and dark ground. */
function ghostOf(t) {
  const { w, h, on } = ghostShape(t, homeLong(t));
  const data = new Uint8ClampedArray(w * h * 4); const [r, g, b] = [1, 3, 5].map((i) => parseInt(PAPER.slice(i, i + 2), 16));
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && on[y * w + x] > 0;
  const dash = (x, y) => inside(x, y) && !((x + y) & 2) && !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = 4 * (y * w + x);
      if (dash(x, y)) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 235; } else if (dash(x - 1, y - 1) || dash(x, y - 1)) { data[i] = 42; data[i + 1] = 32; data[i + 2] = 51; data[i + 3] = 120; } else if (inside(x, y)) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 77; }
    }
  }
  const f = { w, h, data }; const box = opaqueBox([{ w, h, data: data.map((v, i) => (i % 4 === 3 ? (on[i >> 2] ? 255 : 0) : v)) }]);
  return { cv: frameCanvas(f), front: null, box, door: doorFrame(t, homeLong(t), true), open: null, solid: { w, h, on } };
}

// ---------- the portrait card ----------

/**
 * A living picture's card over the screen: the animal big and alive in a picture box, its handwritten name tag, the
 * page's fact, the drawn snack and "Alive since ...". set: puppetOf's; o: { back (playStrip's, the box's backdrop),
 * seed, close (called for the X and a tap beside the card) }. Returns the strip's player.
 */
export function portraitCard(screen, kid, id, set, o) {
  const page = pageFor(id); const since = sinceLine(kid.craft?.pages?.[id]?.d || heldArt(kid.id, id)?.doc?.day, today());
  const veil = document.createElement('div'); veil.className = 'pv-veil';
  veil.innerHTML = `
    <div class="card pv-card" role="dialog" aria-label="${esc(page.name)}" data-id="${esc(id)}">
      <button class="btn ghost round pv-x" data-pv="close" aria-label="Close">✕</button>
      <h2 class="pv-name">${esc(page.name)}</h2>
      <div class="pv-portrait"></div>
      ${set.extras.name ? '<div class="cr-px pv-sign"></div>' : ''}
      ${set.extras.snack ? '<div class="pv-extras"><figure class="pv-snack"><div class="cr-px"></div><figcaption>Snack</figcaption></figure></div>' : ''}
      ${page.fact ? `<p class="rk-fact pv-fact">${esc(page.fact)}</p>` : ''}
      ${since ? `<p class="rk-since pv-since">${esc(since)}</p>` : ''}
    </div>`;
  veil.addEventListener('click', (e) => { if (e.target === veil || e.target.closest('[data-pv="close"]')) { sounds.tap(); o.close(); } });
  screen.append(veil);
  const phone = win.innerWidth <= 700;
  const player = playStrip(veil.querySelector('.pv-portrait'), () => set.live, { span: 1.5, stay: true, mid: true, maxH: phone ? 240 : 300, seed: o.seed, back: o.back });
  const sign = veil.querySelector('.pv-sign');
  if (sign) { const s = signRgba(set.extras.name); sign.replaceChildren(pixelCanvas(s.rgba, s.w, s.h, phone ? 300 : 360, 4)); }
  const snack = veil.querySelector('.pv-snack .cr-px'); const sn = set.extras.snack;
  if (snack && sn) snack.replaceChildren(pixelCanvas(spriteRgba(sn, null), sn.w, sn.h, 96, 3, PAPER));
  return player;
}
