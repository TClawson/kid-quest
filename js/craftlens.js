// The Craft House's come-alive camera (the `lens` station, crafthouse.js): a kid holds up a
// colored page, the game scans it, the animal comes alive, and the kid keeps it.
//
// It opens the live camera at once (craftcam.js, the view the parents' camera test uses): "Hold
// your colored page in the frame", the five black squares turning green, short hints, and the
// frames are grabbed by themselves; "Take a photo instead" and "Pick a photo" under it. The page
// says which page it is by its number strip, so the kid picks nothing. With no camera on the
// device a kind line says the page can be scanned on the tablet. A scan that fails, or is too
// shiny, dark or white, says why in a kid's words with "Try again" (and "Use it anyway" when it
// did read): never a dead end.
//
// The reveal: about a second (a tap skips it) of the flattened page shrinking onto the middle of
// a strip of grass and turning, pixel by pixel, into the animal, which then comes alive there
// (craftshow.js playStrip: it breathes, looks about, and goes off on its own, a tap pokes it); a
// home just stands. Over it "Ava's red fox is
// alive!" ("Ava's fox den is here!"), beside it the handwritten name on a little sign and the
// drawn snack, and "Keep it" or "Scan again". When the page is alive for this kid already, the
// old one stands small beside the new one: "Swap the old coat for this one?", "Swap" or "Keep
// the old one". Keeping stores the picture on this device first (craftstore.js) and only then
// marks the page alive (craftalive.js keepArt); then the rack opens on that page. On a device
// synced with a family the picture also goes to the family's cloud (craftsync.js artKept).
//
// Nothing from the camera is kept: the frames live only until the scan is done, and the small
// flattened page for the reveal only while the reveal is on screen. app.js loads this module
// when the camera is first opened (it brings the scanner and the pages), draws the screen with
// an empty #craft-lens, and mountLens() fills it.

import { ui, kidById, render, save, today } from './ctx.js';
import { VERSIONS, pageFor } from './craftpages.js';
import { partMasks, SHEET, PAPER, SPRITE } from './craftpage.js';
import { scanPage, pageToFrame, spriteRgba } from './pagescan.js';
import { LIVE_LONG } from './craftrules.js';
import { openCamera, closeCamera, cameraState, fileButtons, readPhoto } from './craftcam.js';
import { pixelCanvas, signRgba, livePuppet, playStrip } from './craftshow.js';
import { artDoc, lookFor, extrasOf, isAlive, keepArt, aliveTitle } from './craftalive.js';
import { loadArt, saveArt } from './craftstore.js';
import { artKept } from './craftsync.js';
import { sounds } from './fx.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const OWNER = 'lens';

/** What the camera view says to a kid when it cannot be used. */
const CAM_KID = {
  refused: ['The camera is off', 'Ask a grown-up to let Kid Quest use the camera. A photo works too!'],
  none: ['No camera here', 'This one has no camera. You can scan your page on the tablet!'],
  busy: ['The camera is busy', 'Another app is using it. Close that app, then tap Try again.'],
  paused: ['Camera off', 'The camera is off while you take a photo.'],
  error: ['The camera did not start', 'Tap Try again, or use a photo.'],
};
/** Why a scan did not work, in a kid's words (by pagescan.js scanPage().reason). */
const WHY = {
  'no-page': 'I could not see your whole page. Show all five black squares.',
  'no-number': 'I could not read the number strip at the top. Show the whole page.',
  'unknown-page': 'That is not one of the coloring pages. Try a page from the rack.',
  photo: 'That photo would not open. Try another one.',
  error: 'Oops, that did not work. Try again!',
};
/** What a scan that did read wants to say (by scanPage().warnings code); other warnings say nothing. */
const WARN = {
  glare: 'Too shiny in places. Tilt the page a little.',
  dark: 'It is a bit dark here. Find more light.',
  blank: 'It is still mostly white. Color some more?',
};
const TITLE = 'Hold your colored page in the frame';

// phase: 'start' | 'busy' | 'fail' | 'reveal'
const L = { phase: 'start', kidId: null, auto: false, gen: 0, why: '', found: null, saving: false, err: '', intro: true, play: null, small: null };

/** For tests: what the camera is doing. */
export function lensState() {
  const cam = cameraState(); const f = L.found;
  return { phase: L.phase, camera: cam.owner === OWNER ? cam.state : 'closed', page: f?.t.id || null, swap: Boolean(f?.swap), intro: Boolean(L.play?.intro), saving: L.saving, err: L.err, why: L.why };
}

export function viewLens() {
  const kid = kidById(ui.kidId);
  if (!kid) { ui.view = 'kid'; return ''; }
  return `
    <div class="screen lens" style="--kid:${esc(kid.color)}">
      <header class="kid-head">
        <button class="btn ghost round" data-action="lens-back" aria-label="Back to the Craft House">←</button>
        <div class="kid-title"><b>📷 Come-alive camera</b><small>Bring ${esc(kid.name)}'s colored pages to life</small></div>
      </header>
      <div id="craft-lens"></div>
    </div>`;
}

/** The camera station: a fresh start, and the camera opens as soon as the screen is up. */
export function enterLens() {
  leave();
  L.kidId = ui.kidId; L.auto = true;
  render();
}

export function mountLens(root) {
  const el = root.querySelector('#craft-lens');
  if (!el) { if (L.kidId) leave(); return; }
  if (el.dataset.live) return;
  el.dataset.live = '1';
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  L.kidId ||= ui.kidId;
  paint();
  if (L.auto) { L.auto = false; if (hasCamera()) openCam(); }
}

/** The kid left the camera's screen: the camera off, the scan and the reveal forgotten. */
function leave() {
  closeCamera(OWNER);
  stopPlay();
  L.gen += 1;
  Object.assign(L, { phase: 'start', kidId: null, auto: false, why: '', found: null, saving: false, err: '', intro: true });
}

const root = () => document.getElementById('craft-lens');
const hasCamera = () => Boolean(navigator.mediaDevices?.getUserMedia);
const nextPaint = () => new Promise((done) => { const t = setTimeout(done, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); done(); })); });

function openCam() {
  if (L.phase === 'busy') return;
  stopPlay();
  L.phase = 'start'; L.found = null; L.why = ''; L.err = '';
  paint();
  openCamera({ owner: OWNER, say: CAM_KID, title: TITLE, details: false, onFrames: (frames) => runScan(frames), onPhoto: fromFile });
}

async function fromFile(file) {
  if (!file || L.phase === 'busy') return;
  closeCamera(OWNER);
  const gen = L.gen;
  L.phase = 'busy'; stopPlay(); paint();
  const photo = await readPhoto(file);
  if (gen !== L.gen) return;
  if (!photo) { failed(WHY.photo); return; }
  await runScan([photo.frame]);
}

// ---------- the scan ----------

async function runScan(frames) {
  const gen = L.gen;
  L.phase = 'busy'; L.found = null; stopPlay(); paint(); window.scrollTo(0, 0);
  await nextPaint();   // "Bringing it to life" shows before the tablet is busy for a second or two
  if (gen !== L.gen) return;
  let scan;
  try { scan = scanPage(frames, VERSIONS); } catch { scan = { ok: false, reason: 'error' }; }
  const t = scan.ok && pageFor(scan.page, scan.n);   // the page as it was printed: an older drawing too
  if (!t || !scan.lookA) { failed(WHY[scan.reason] || WHY['no-page']); return; }
  const kid = kidById(L.kidId);
  let found;
  try {
    const doc = artDoc(scan);
    const held = kid ? await loadArt(kid.id, t.id) : null;
    const swap = isAlive(kid, t.id);
    const was = held && pageFor(t.id, held.doc.n);   // the drawing the old coat was colored on
    found = {
      t, doc, held, swap,
      anim: livePuppet(lookFor(doc, t), t),
      old: swap && was ? livePuppet(lookFor(held.doc, was), was) : null,
      extras: extrasOf(doc),
      sheet: flatPage(scan, frames, t),
    };
  } catch { failed(WHY.error); return; }
  if (gen !== L.gen) return;
  frames.length = 0;   // the camera's frames go now; only the small picture is left
  L.found = found;
  const warn = (scan.warnings || []).map((w) => w.code).find((c) => WARN[c]);
  if (warn) { failed(WARN[warn], true); return; }
  reveal();
}

function failed(why, readable = false) {
  L.phase = 'fail'; L.why = why;
  if (!readable) L.found = null;
  paint();
}

/** How many pixels across the reveal's page has for each pixel of a sprite SPRITE long: it starts as a photo, not as blocks. */
const FINE = 3;

/**
 * The page as the camera saw it, flattened, with q pixels across for each pixel of the living
 * animal (LIVE_LONG long; as fine as FINE is for a full-size sprite), for the reveal:
 * { sheet: { w, h, data (RGBA) }, at: [x, y] where the sprite's top-left pixel is on it (in
 * sprite pixels), q }.
 */
function flatPage(scan, frames, t, q = Math.ceil((FINE * SPRITE) / LIVE_LONG)) {
  let i = -1; scan.frames.forEach((f, j) => { if (f.ok && f.H && frames[j]) i = j; });
  if (i < 0) return null;
  const fr = scan.frames[i]; const img = frames[i]; const m = partMasks(t, LIVE_LONG);
  const ox = Math.ceil(m.x * m.s); const oy = Math.ceil(m.y * m.s);
  const w = Math.round(SHEET.w * m.s) * q; const h = Math.round(SHEET.h * m.s) * q; const data = new Uint8ClampedArray(w * h * 4);
  const paper = [246, 239, 224];
  for (let v = 0; v < h; v += 1) {
    for (let u = 0; u < w; u += 1) {
      const [x, y] = pageToFrame(fr, m.x + ((u + 0.5) / q - ox) / m.s, m.y + ((v + 0.5) / q - oy) / m.s);
      const X = Math.round(x); const Y = Math.round(y); const d = 4 * (v * w + u);
      if (X >= 0 && Y >= 0 && X < img.width && Y < img.height) { const s = 4 * (Y * img.width + X); data[d] = img.data[s]; data[d + 1] = img.data[s + 1]; data[d + 2] = img.data[s + 2]; } else { data[d] = paper[0]; data[d + 1] = paper[1]; data[d + 2] = paper[2]; }
      data[d + 3] = 255;
    }
  }
  return { sheet: { w, h, data }, at: [ox, oy], q };
}

function reveal() {
  L.phase = 'reveal'; L.intro = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; L.err = '';
  sounds.day?.();
  paint();
  window.scrollTo(0, 0);
}

// ---------- keeping it ----------

async function keep() {
  const f = L.found; if (!f || L.saving) return;
  const gen = L.gen;
  L.saving = true; L.err = ''; paintSide();
  const day = today();
  const rev = await keepArt(() => kidById(L.kidId), f.t.id, f.doc, day, f.held, saveArt);
  if (rev) artKept(L.kidId, f.t.id, rev, day);   // to the family's cloud too, when synced
  if (gen !== L.gen) return;
  L.saving = false;
  if (!rev) { L.err = 'The tablet could not keep it just now. Nothing changed. Try again in a little while.'; paintSide(); return; }
  save();
  sounds.task?.();
  toRack(f.t.id);
}

/** Off to the page rack with that page open. */
function toRack(id) {
  leave();
  ui.view = 'rack'; ui.rackPage = id;
  render();
  window.scrollTo(0, 0);
}

// ---------- events ----------

function onClick(e) {
  const b = e.target.closest('[data-lens]'); if (!b) return;
  const what = b.dataset.lens;
  if (what === 'cam' || what === 'again') { sounds.tap(); openCam(); }
  else if (what === 'anyway' && L.found) { sounds.tap(); reveal(); }
  else if (what === 'keep' || what === 'swap') keep();
  else if (what === 'old' && L.found) { sounds.tap(); toRack(L.found.t.id); }
}

function onChange(e) {
  const input = e.target.closest('[data-cr-file]'); if (!input) return;
  const file = input.files?.[0];
  input.value = '';
  fromFile(file);
}

/** The buttons of app.js (data-action). */
export const lensActions = {
  'lens-back': () => { leave(); ui.view = 'kid'; render(); },
};

// ---------- drawing ----------

function paint() {
  const el = root(); if (!el) return;
  stopPlay();
  el.dataset.lensState = L.phase;
  el.innerHTML = L.phase === 'busy' ? busyHtml() : L.phase === 'fail' ? failHtml() : L.phase === 'reveal' ? revealHtml() : startHtml();
  if (L.phase === 'reveal') drawReveal();
}

function startHtml() {
  const cam = hasCamera();
  return `
    <div class="card lens-card lens-start">
      <h2>${esc(cam ? TITLE : 'Bring a colored page to life')}</h2>
      ${cam ? '<p>The camera finds the five black squares and takes the picture by itself.</p>' : '<p class="lens-nocam">No camera here. You can scan your page on the tablet!</p>'}
      ${cam ? '<button class="btn huge" data-lens="cam">📷 Open the camera</button>' : ''}
      <div class="row wrap lens-files">${fileButtons()}</div>
    </div>`;
}

const busyHtml = () => `
    <div class="card lens-card cr-busy" aria-live="polite">
      <div class="cr-spark" aria-hidden="true">✨</div>
      <h2>Bringing it to life...</h2>
    </div>`;

function failHtml() {
  return `
    <div class="card lens-card lens-fail" data-lens-why>
      <h2>Let's try that again</h2>
      <p class="lens-why">${esc(L.why)}</p>
      <div class="row wrap lens-buttons">
        <button class="btn huge" data-lens="again">📷 Try again</button>
        ${L.found ? '<button class="btn huge ghost" data-lens="anyway">✨ Use it anyway</button>' : ''}
      </div>
    </div>`;
}

function revealHtml() {
  const f = L.found; const kid = kidById(L.kidId);
  return `
    <div class="lens-reveal" data-page="${esc(f.t.id)}">
      <h2 class="lens-title">${esc(aliveTitle(kid, f.t))}</h2>
      <div class="lens-show">
        <div class="lens-stage" data-stage></div>
        <div class="lens-side" data-side>${sideHtml()}</div>
      </div>
    </div>`;
}

function sideHtml() {
  const f = L.found;
  const extras = `${f.extras.name || f.extras.snack ? `<div class="lens-extras">
      ${f.extras.name ? '<figure class="lens-sign"><div class="cr-px" data-sign></div><figcaption>Name</figcaption></figure>' : ''}
      ${f.extras.snack ? '<figure class="lens-snack"><div class="cr-px" data-snack></div><figcaption>Snack</figcaption></figure>' : ''}
    </div>` : ''}`;
  const wait = L.saving ? ' disabled' : '';
  const err = L.err ? `<p class="lens-err" role="alert">${esc(L.err)}</p>` : '';
  if (f.swap) {
    return `${extras}
    <div class="lens-swap">
      <figure class="lens-old"><div class="lens-old-pic" data-old>${f.old ? '' : '<span>On another tablet</span>'}</div><figcaption>The old coat</figcaption></figure>
      <p class="lens-ask">Swap the old coat for this one?</p>
    </div>
    ${err}
    <div class="lens-buttons">
      <button class="btn huge" data-lens="swap"${wait}>🔁 Swap</button>
      <button class="btn huge ghost" data-lens="old"${wait}>Keep the old one</button>
    </div>`;
  }
  return `${extras}${err}
    <div class="lens-buttons">
      <button class="btn huge" data-lens="keep"${wait}>💚 Keep it</button>
      <button class="btn huge ghost" data-lens="again"${wait}>📷 Scan again</button>
    </div>`;
}

function paintSide() {
  const side = root()?.querySelector('[data-side]'); if (!side || !L.found) return;
  const old = L.small; L.small = null;
  side.innerHTML = sideHtml();
  drawSide();
  old?.stop();
}

function drawReveal() {
  const el = root(); const f = L.found; if (!el || !f) return;
  drawSide();   // first: the side takes its room, and the strip fills what is left
  const stage = el.querySelector('[data-stage]');
  // the strip as big as the screen lets it be, with room left for the title and, on a phone, the
  // buttons under it, and wide enough for the animal to go about and pounce
  const phone = window.innerWidth <= 700;
  const maxH = Math.max(160, window.innerHeight - (phone ? 430 : 190));
  L.play = playStrip(stage, () => f.anim, { span: phone ? 2 : 2.4, maxH, mid: true, intro: L.intro && f.sheet ? f.sheet : null });
  L.intro = false;   // a redraw does not play it again
}

function drawSide() {
  const el = root(); const f = L.found; if (!el || !f) return;
  const sign = el.querySelector('[data-sign]');
  if (sign && f.extras.name) { const s = signRgba(f.extras.name); sign.replaceChildren(pixelCanvas(s.rgba, s.w, s.h, 220, 3)); }
  const snack = el.querySelector('[data-snack]');
  if (snack && f.extras.snack) snack.replaceChildren(pixelCanvas(spriteRgba(f.extras.snack, null), f.extras.snack.w, f.extras.snack.h, 96, 3, PAPER));
  const old = el.querySelector('[data-old]');
  if (old && f.old) L.small = playStrip(old, () => f.old, { span: 1, room: 110, min: 0, stay: true, poke: false });
}

function stopPlay() {
  L.play?.stop(); L.play = null;
  L.small?.stop(); L.small = null;
}

window.addEventListener('resize', () => { if (L.phase === 'reveal' && root()) paint(); });
