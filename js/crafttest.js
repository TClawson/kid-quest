// Settings › Test tools › Craft House camera test (behind the parent PIN): a page for trying the
// Craft House's printed coloring pages and the page scanner on the family's own tablet, paper
// and crayons, before kids ever see it. It prints the fox page and the color test page in an
// in-app print view, opens the tablet's back camera full screen, lights up the five black
// squares as it finds them and grabs a few frames by itself once the page holds still (or
// takes one photo from the camera app or the gallery), then shows what the scan made: the
// kid's real coloring (look A) and one color a part (look B) side by side, the fox walking on
// grass (a page whose animal hops or perches, or a home, stands on it), the name and snack
// boxes, and every number, with a button that copies a report to paste into a chat. The color
// test page shows the color read from each box instead.
//
// Nothing here reads or writes the kids' or the family's data: no app state, no family sync,
// no storage. The camera stops when its view closes; no frame or photo is kept.
//
// app.js draws the screen with an empty #craft-test; mountCraftTest() fills it after each
// redraw. The print view and the camera view sit over the whole app (like the songbook's
// sheet), and the back gesture closes them.

import { esc } from './ctx.js';
import { PAGES } from './craftpages.js';
import { pageSvg, PATCHES, PAPER } from './craftpage.js';
import { toGrey, track, scanPage, spriteRgba, HINTS } from './pagescan.js';
import { puppetFrames, mirror, walks, STRIDE } from './craftrig.js';

const FOX = PAGES.find((p) => p.id === 'oak-fox') || PAGES[0];
const SHEETS = { fox: { t: FOX, name: 'Fox page' }, patches: { t: PATCHES, name: 'Color test page' } };
const ALL = [...PAGES, PATCHES];
const TRACK_W = 960;        // the live view looks at a copy this wide
const TRACK_MS = 200;       // and this often
const HOLD_MS = 500;        // the page holds still this long before frames are grabbed
const GRAB = 4;             // frames grabbed
const GRAB_GAP = 120;       // ms between them
const PHOTO_MAX = 2560;     // a photo's long side is shrunk to this before scanning
const STEP_MS = 125;        // the walk: 8 frames a second

const C = {
  phase: 'home',   // 'home' | 'busy' | 'result'
  result: null,    // { scan, from, size, used, frames, grabMs, wallMs, at, live }
  anim: null,      // { A, B } puppet frames of the fox
  look: 'A',
  copied: '',      // '' | 'ok' | 'fail'
  walk: null,      // the walk's timer and where the fox is
};
const CAM = { open: false, el: null, stream: null, state: '', error: '', timer: 0, prev: null, readySince: 0, grabbing: false, wake: null, small: null, found: 0 };
let printEl = null;

/** The test page's screen. The live parts are filled in by mountCraftTest(). */
export function viewCraft() {
  return `
    <div class="screen craft">
      <header class="top row">
        <button class="btn ghost round" data-action="craft-back" aria-label="Back">←</button>
        <h1 class="grow">Craft House camera test</h1>
      </header>
      <div id="craft-test"></div>
    </div>`;
}

/** For tests: what the page is doing. */
export function craftTestState() {
  const s = C.result?.scan;
  return { phase: C.phase, camera: CAM.open ? CAM.state : 'closed', found: CAM.found, grabbing: CAM.grabbing, print: Boolean(printEl && !printEl.hidden), ok: s ? s.ok : null, page: s?.page || null, markers: s?.markers ?? null, frames: C.result?.frames ?? 0, walking: Boolean(C.walk), steps: C.walk?.steps || 0, look: C.look, wake: Boolean(CAM.wake) };
}

export function mountCraftTest(root) {
  const el = root.querySelector('#craft-test');
  if (!el) { leave(); return; }
  if (!el.dataset.live) {
    el.dataset.live = '1';
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    paint();
  }
}

/** The parent left the page: camera off, print view shut, the result forgotten. */
function leave() {
  if (CAM.open) closeCam();
  if (printEl && !printEl.hidden) closePrint();
  stopWalk();
  C.phase = 'home'; C.result = null; C.anim = null; C.copied = ''; C.look = 'A';
}

const root = () => document.getElementById('craft-test');
const nextPaint = () => new Promise((done) => { const t = setTimeout(done, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); done(); })); });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const ms = (v) => `${Math.round(v)} ms`;

// ---------- the print view ----------

function openPrint(which) {
  const sheet = SHEETS[which]; if (!sheet) return;
  printEl ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cr-print', hidden: true }));
  const already = !printEl.hidden && history.state?.kqCraft === 'print';
  printEl.innerHTML = `<div class="cr-bar">
      <button class="btn ghost" data-cr="print-close">◂ Back</button>
      <b class="cr-title">${esc(sheet.name)}</b>
      <span class="cr-sp"></span>
      <button class="btn" data-cr="print-go">🖨️ Print</button>
    </div>
    <p class="cr-note">Print on Letter paper at full size: scale 100%, not "fit to page". Color, or black and white, both work.</p>
    <div class="cr-pages"><div class="cr-page" data-sheet="${which}">${pageSvg(sheet.t, { set: 'Kid Quest camera test' })}</div></div>`;
  if (!printEl.dataset.live) { printEl.dataset.live = '1'; printEl.addEventListener('click', onClick); }
  printEl.hidden = false;
  printEl.scrollTop = 0;
  document.documentElement.classList.add('cr-print-open');
  fitPrint();
  // the back gesture closes the view, not the app
  if (!already) history.pushState({ ...(history.state || {}), kqCraft: 'print' }, '');
}
function hidePrint() {
  if (!printEl) return;
  printEl.hidden = true; printEl.innerHTML = '';
  document.documentElement.classList.remove('cr-print-open');
}
function closePrint() {
  const back = history.state?.kqCraft === 'print';
  hidePrint();
  if (back) history.back();
}
/** The 8.5-inch sheet zoomed to fit the screen; printing uses its real size. */
function fitPrint() {
  if (!printEl || printEl.hidden) return;
  printEl.style.setProperty('--k', Math.min(1, (window.innerWidth - 24) / (8.5 * 96)).toFixed(3));
}

// ---------- the camera ----------

const CAM_SAY = {
  refused: ['The camera is not allowed yet', 'That is OK. To scan live, allow the camera for Kid Quest: tap the lock or ⓘ next to the address in Chrome, or open Android Settings › Apps › Chrome › Permissions. Then tap Try again. A photo works too.'],
  none: ['No camera found', 'This device has no camera the game can use. You can still take a photo with another app or pick one below.'],
  busy: ['The camera is busy', 'Another app is using the camera. Close it, then tap Try again.'],
  paused: ['Camera paused', 'The live camera is off while you take a photo.'],
  error: ['The camera did not start', 'Tap Try again, or use a photo below.'],
};

function camHtml() {
  const say = CAM_SAY[CAM.state];
  return `
    <video class="cr-video" playsinline muted autoplay></video>
    <canvas class="cr-over"></canvas>
    <div class="cr-cam-top">
      <button class="btn ghost" data-cr="cam-close">◂ Back</button>
      <div class="cr-mini" aria-label="Black squares found">${['tl', 'tr', 'mid', 'bl', 'br'].map((id) => `<i class="cr-dot cr-${id}" data-dot="${id}"></i>`).join('')}</div>
      <p class="cr-hint" data-cr-hint aria-live="polite">${CAM.state === 'starting' ? 'Starting the camera...' : ''}</p>
    </div>
    ${say ? `<div class="cr-cam-msg card" data-cam-msg="${CAM.state}">
      <h2>${esc(say[0])}</h2>
      <p class="small">${esc(say[1])}</p>
      ${CAM.error ? `<p class="muted small">${esc(CAM.error)}</p>` : ''}
      ${CAM.state === 'none' ? '' : `<button class="btn" data-cr="cam-retry">${CAM.state === 'paused' ? 'Use the live camera' : 'Try again'}</button>`}
    </div>` : ''}
    <div class="cr-cam-bottom">
      ${fileButtons()}
    </div>`;
}
const fileButtons = () => `
      <label class="btn ghost cr-file" data-cr="take">📸 Take a photo instead<input type="file" accept="image/*" capture="environment" data-cr-file="camera app" hidden></label>
      <label class="btn ghost cr-file">🖼️ Pick a photo<input type="file" accept="image/*" data-cr-file="gallery" hidden></label>`;

function paintCam() {
  if (!CAM.el) return;
  const video = CAM.el.querySelector('video');
  const keep = video?.srcObject;
  CAM.el.dataset.camState = CAM.state;
  CAM.el.innerHTML = camHtml();
  if (keep && CAM.state === 'live') { const v = CAM.el.querySelector('video'); v.srcObject = keep; v.play().catch(() => {}); }
}

async function openCam() {
  if (C.phase === 'busy') return;
  if (!CAM.el) {
    CAM.el = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cr-cam', hidden: true }));
    CAM.el.addEventListener('click', onClick);
    CAM.el.addEventListener('change', onChange);
  }
  const fresh = !CAM.open;
  CAM.open = true; CAM.el.hidden = false;
  document.documentElement.classList.add('cr-cam-open');
  if (fresh) history.pushState({ ...(history.state || {}), kqCraft: 'cam' }, '');
  takeWake();
  await startStream();
}

async function startStream() {
  stopStream();
  CAM.state = 'starting'; CAM.error = ''; CAM.prev = null; CAM.readySince = 0; CAM.found = 0; CAM.grabbing = false;
  paintCam();
  if (!navigator.mediaDevices?.getUserMedia) { CAM.state = 'none'; paintCam(); return; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch (e) {
    if (!CAM.open) return;
    const n = e?.name;
    CAM.state = n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'refused'
      : n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError' ? 'none'
        : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'error';
    if (CAM.state === 'error') CAM.error = `${n || 'Error'}: ${e?.message || e}`;
    paintCam();
    return;
  }
  if (!CAM.open || CAM.state !== 'starting') { stream.getTracks().forEach((t) => t.stop()); return; }
  CAM.stream = stream;
  const video = CAM.el.querySelector('video');
  video.srcObject = stream;
  video.play().catch(() => {});
  for (let i = 0; i < 100 && !video.videoWidth && CAM.stream === stream; i += 1) await sleep(50);
  if (CAM.stream !== stream) return;
  if (!video.videoWidth) { stopStream(); CAM.state = 'error'; CAM.error = 'The camera sent no picture.'; paintCam(); return; }
  CAM.state = 'live';
  CAM.el.dataset.camState = 'live';
  setHint(HINTS.none);
  CAM.timer = setTimeout(tick, 0);
}

function stopStream() {
  clearTimeout(CAM.timer); CAM.timer = 0;
  if (CAM.stream) CAM.stream.getTracks().forEach((t) => t.stop());
  CAM.stream = null;
  const v = CAM.el?.querySelector('video'); if (v) v.srcObject = null;
}

function hideCam() {
  stopStream();
  CAM.open = false; CAM.state = ''; CAM.grabbing = false; CAM.found = 0;
  if (CAM.el) { CAM.el.hidden = true; CAM.el.innerHTML = ''; }
  document.documentElement.classList.remove('cr-cam-open');
  releaseWake();
}
function closeCam() {
  const back = history.state?.kqCraft === 'cam';
  hideCam();
  if (back) history.back();
}

function setHint(text) { const h = CAM.el?.querySelector('[data-cr-hint]'); if (h && h.textContent !== text) h.textContent = text; }

// one look at the live picture: find the squares, light them, and grab frames once the page holds still
function tick() {
  CAM.timer = 0;
  if (!CAM.open || CAM.state !== 'live' || CAM.grabbing) return;
  const video = CAM.el.querySelector('video'); const vw = video.videoWidth; const vh = video.videoHeight;
  if (vw && vh) {
    const tw = Math.min(TRACK_W, vw); const th = Math.round((vh * tw) / vw);
    CAM.small ||= document.createElement('canvas');
    if (CAM.small.width !== tw || CAM.small.height !== th) { CAM.small.width = tw; CAM.small.height = th; }
    const cx = CAM.small.getContext('2d', { willReadFrequently: true });
    cx.drawImage(video, 0, 0, tw, th);
    const g = toGrey(cx.getImageData(0, 0, tw, th).data, tw, th, 1);
    const t = track(g.data, g.w, g.h, CAM.prev);
    CAM.prev = t;
    CAM.found = t.markers.filter((m) => m.id).length;
    drawOverlay(t, vw / tw, vw, vh);
    setHint(t.text);
    const now = performance.now();
    if (t.ready) {
      CAM.readySince ||= now;
      if (now - CAM.readySince >= HOLD_MS) { grab(video, now); return; }
    } else CAM.readySince = 0;
  }
  CAM.timer = setTimeout(tick, TRACK_MS);
}

function drawOverlay(t, k, vw, vh) {
  const cv = CAM.el.querySelector('.cr-over'); if (!cv) return;
  const W = cv.clientWidth; const H = cv.clientHeight; const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
  // the video is shown whole (contain): grey pixels to screen
  const s = Math.min(W / vw, H / vh); const ox = (W - vw * s) / 2; const oy = (H - vh * s) / 2;
  const X = (x) => ox + x * k * s; const Y = (y) => oy + y * k * s;
  if (t.corners) {
    cx.strokeStyle = t.ready ? '#40c057' : '#ffffff'; cx.lineWidth = 3; cx.setLineDash(t.ready ? [] : [10, 8]);
    cx.beginPath(); t.corners.forEach(([x, y], i) => (i ? cx.lineTo(X(x), Y(y)) : cx.moveTo(X(x), Y(y)))); cx.closePath(); cx.stroke(); cx.setLineDash([]);
  }
  for (const m of t.markers) {
    const r = Math.max(10, m.r * k * s);
    cx.lineWidth = 4; cx.strokeStyle = m.id ? '#2f9e44' : '#fab005'; cx.fillStyle = m.id ? 'rgba(64, 192, 87, 0.35)' : 'rgba(250, 176, 5, 0.25)';
    cx.fillRect(X(m.x) - r, Y(m.y) - r, 2 * r, 2 * r); cx.strokeRect(X(m.x) - r, Y(m.y) - r, 2 * r, 2 * r);
  }
  const lit = new Set(t.markers.map((m) => m.id).filter(Boolean));
  CAM.el.querySelectorAll('[data-dot]').forEach((d) => d.classList.toggle('on', lit.has(d.dataset.dot)));
}

async function grab(video, readyAt) {
  CAM.grabbing = true;
  setHint('Got it! Hold still...');
  CAM.el.classList.add('cr-flash');
  const vw = video.videoWidth; const vh = video.videoHeight;
  const big = document.createElement('canvas'); big.width = vw; big.height = vh;
  const cx = big.getContext('2d', { willReadFrequently: true });
  const frames = [];
  for (let i = 0; i < GRAB; i += 1) {
    if (i) await sleep(GRAB_GAP);
    if (!CAM.open) return;
    cx.drawImage(video, 0, 0, vw, vh);
    frames.push(cx.getImageData(0, 0, vw, vh));
  }
  const grabMs = performance.now() - readyAt; const live = CAM.found;
  CAM.el.classList.remove('cr-flash');
  closeCam();
  await runScan(frames, { from: 'live camera', size: [vw, vh], used: [vw, vh], grabMs, live });
}

// ---------- keeping the screen awake while the camera is open ----------

async function takeWake() {
  if (CAM.wake || !CAM.open || document.visibilityState !== 'visible' || !navigator.wakeLock?.request) return;
  try {
    const s = await navigator.wakeLock.request('screen');
    if (!CAM.open) { s.release().catch(() => {}); return; }
    CAM.wake = s;
    s.addEventListener?.('release', () => { if (CAM.wake === s) CAM.wake = null; });
  } catch { /* the screen may sleep; the camera still works */ }
}
function releaseWake() {
  const s = CAM.wake; CAM.wake = null;
  if (s) s.release().catch(() => {});
}

// ---------- a photo instead ----------

async function fromFile(file, how) {
  if (!file || C.phase === 'busy') return;
  if (CAM.open) closeCam();
  C.phase = 'busy'; C.result = null; stopWalk(); paint(); window.scrollTo(0, 0);
  let img;
  try {
    img = await createImageBitmap(file);
  } catch {
    img = await new Promise((done) => { const im = new Image(); const url = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(url); done(im); }; im.onerror = () => { URL.revokeObjectURL(url); done(null); }; im.src = url; });
  }
  const iw = img?.width || 0; const ih = img?.height || 0;
  if (!iw || !ih) {
    C.phase = 'result'; C.result = { scan: { ok: false, reason: 'photo', text: 'That file could not be opened as a picture.' }, from: `photo (${how})`, size: [0, 0], used: [0, 0], frames: 0, at: new Date() };
    paint(); return;
  }
  const s = Math.min(1, PHOTO_MAX / Math.max(iw, ih)); const w = Math.round(iw * s); const h = Math.round(ih * s);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, w, h);
  img.close?.();
  await runScan([cx.getImageData(0, 0, w, h)], { from: `photo (${how})`, size: [iw, ih], used: [w, h] });
}

// ---------- the scan ----------

async function runScan(frames, info) {
  C.phase = 'busy'; C.result = null; C.copied = ''; stopWalk(); paint(); window.scrollTo(0, 0);
  await nextPaint();   // "Bringing it to life" shows before the tablet is busy for a second or two
  const t0 = performance.now(); let scan;
  try { scan = scanPage(frames, ALL); } catch (e) { scan = { ok: false, reason: 'error', text: `The scan stopped: ${e?.message || e}` }; }
  const wallMs = performance.now() - t0;
  C.anim = null;
  const t = scan.ok && ALL.find((p) => p.id === scan.page);
  if (t && scan.lookA) {
    try {
      const pack = (look) => { const f = puppetFrames(look, t); const walk = f.walk; return { right: { walk, stand: f.stand, blink: f.blink }, left: { walk: walk.map(mirror), stand: mirror(f.stand), blink: mirror(f.blink) } }; };
      C.anim = { A: pack(scan.lookA), B: pack(scan.lookB) };
    } catch (e) { C.anim = null; scan.puppetError = String(e?.message || e); }
  }
  C.result = { scan, ...info, frames: frames.length, wallMs, at: new Date() };
  C.phase = 'result'; C.look = 'A';
  paint();
  window.scrollTo(0, 0);
}

// ---------- events ----------

function onClick(e) {
  const b = e.target.closest('[data-cr]'); if (!b) return;
  const what = b.dataset.cr;
  if (what === 'print') openPrint(b.dataset.sheet);
  else if (what === 'print-close') closePrint();
  else if (what === 'print-go') window.print();
  else if (what === 'scan' || what === 'again') openCam();
  else if (what === 'cam-close') closeCam();
  else if (what === 'cam-retry') startStream();
  else if (what === 'take' && CAM.open && CAM.stream) { stopStream(); CAM.state = 'paused'; paintCam(); }   // the camera app needs the camera
  else if (what === 'look') { C.look = b.dataset.look === 'B' ? 'B' : 'A'; root()?.querySelectorAll('[data-cr="look"]').forEach((x) => x.classList.toggle('on', x.dataset.look === C.look)); }
  else if (what === 'copy') copyReport();
  else if (what === 'home') { stopWalk(); C.phase = 'home'; C.result = null; paint(); }
}

function onChange(e) {
  const input = e.target.closest('[data-cr-file]'); if (!input) return;
  const file = input.files?.[0]; const how = input.dataset.crFile;
  input.value = '';
  fromFile(file, how);
}

window.addEventListener('popstate', () => {
  if (printEl && !printEl.hidden) hidePrint();
  else if (CAM.open) hideCam();
});
globalThis.document?.addEventListener('visibilitychange', () => { if (CAM.open && document.visibilityState === 'visible') takeWake(); });
window.addEventListener('resize', () => {
  fitPrint();
  if (C.phase === 'result' && root()) drawResult();
});

// ---------- drawing the page ----------

function paint() {
  const el = root(); if (!el) return;
  el.dataset.crState = C.phase === 'result' ? (C.result?.scan?.ok ? 'result' : 'failed') : C.phase;
  const top = C.phase === 'busy' ? busyHtml() : C.phase === 'result' ? resultHtml() : '';
  el.innerHTML = `${top}
    <div class="card cr-step">
      <h2>1. Print</h2>
      <p class="muted small">Print on plain Letter paper at full size. Have a kid color the fox, and the color test page with the pencils, crayons and markers they use most.</p>
      <div class="row wrap">
        <button class="btn" data-cr="print" data-sheet="fox">🖨️ Fox page</button>
        <button class="btn ghost" data-cr="print" data-sheet="patches">🖨️ Color test page</button>
      </div>
    </div>
    <div class="card cr-step">
      <h2>2. Scan</h2>
      <p class="muted small">Lay the page flat in good light. Hold the tablet over it until all five black squares turn green. It takes the pictures by itself.</p>
      <button class="btn huge" data-cr="scan">📷 Scan a page</button>
      <div class="row wrap cr-files">${fileButtons()}</div>
    </div>
    <div class="card">
      <h2>Things to try</h2>
      <ol class="small listen-tries">
        <li>Scan by day near a window, and at night under a lamp.</li>
        <li>Scan from straight above, then tilted a little.</li>
        <li>Put a thumb over one black square: four are enough.</li>
        <li>Try the camera app photo too, and one from a phone.</li>
        <li>Copy the report after each scan and send it, with which look you like best.</li>
      </ol>
      <p class="muted small">Nothing is saved, and the kids' data is not touched. The camera turns off when you leave its view.</p>
    </div>`;
  if (C.phase === 'result') drawResult();
}

const busyHtml = () => `
    <div class="card cr-busy" aria-live="polite">
      <div class="cr-spark" aria-hidden="true">✨</div>
      <h2>Bringing it to life...</h2>
      <p class="muted small">Reading the page. This can take a few seconds.</p>
    </div>`;

function resultHtml() {
  const { scan } = C.result;
  if (!scan.ok) {
    return `
    <div class="card cr-result cr-fail" data-cr-result="failed">
      <h2>That page could not be read</h2>
      <p>${esc(scan.text || 'No page was found.')}</p>
      <p class="muted small">Check that all five black squares are in the picture, the page is flat, and the light is good.</p>
      <button class="btn huge" data-cr="again">📷 Scan again</button>
    </div>
    ${numbersHtml()}`;
  }
  if (scan.kind === 'patches') return `${patchesHtml()}${numbersHtml()}`;
  const t = ALL.find((p) => p.id === scan.page);
  return `
    <div class="card cr-result" data-cr-result="animal">
      <h2>${esc(t?.name || scan.page)}: ${t?.kind === 'home' ? 'here it is!' : "it's alive!"}</h2>
      <div class="cr-looks">
        <figure><div class="cr-px" data-sprite="A"></div><figcaption><b>Look A</b> the real coloring</figcaption></figure>
        <figure><div class="cr-px" data-sprite="B"></div><figcaption><b>Look B</b> one color a part</figcaption></figure>
      </div>
      <div class="cr-walk" data-walk></div>
      <div class="row cr-switch">
        <span class="small">${t && !walks(t) ? 'Showing' : 'Walking'}:</span>
        <span class="cr-seg"><button class="${C.look === 'A' ? 'on' : ''}" data-cr="look" data-look="A">Look A</button><button class="${C.look === 'B' ? 'on' : ''}" data-cr="look" data-look="B">Look B</button></span>
      </div>
      ${scan.puppetError ? `<p class="listen-error small">The walk could not be made: ${esc(scan.puppetError)}</p>` : ''}
      <div class="cr-boxes">
        <figure><div class="cr-px" data-box="name"></div><figcaption>Name box${scan.name?.blank ? ': nothing written' : ''}</figcaption></figure>
        <figure><div class="cr-px" data-box="snack"></div><figcaption>${scan.snack ? 'Snack' : 'Snack: nothing drawn'}</figcaption></figure>
      </div>
      <button class="btn huge" data-cr="again">📷 Scan again</button>
    </div>
    ${numbersHtml()}`;
}

const MEDIA_ROWS = [['pencil', 'soft', 'Pencil, soft'], ['pencil', 'hard', 'Pencil, hard'], ['crayon', 'soft', 'Crayon, soft'], ['crayon', 'hard', 'Crayon, hard'], ['marker', '', 'Marker'], ['paper', '', 'Left white']];
const hex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
function patchesHtml() {
  const list = C.result.scan.patches; const hues = [...new Set(list.map((p) => p.hue))];
  const rows = MEDIA_ROWS.filter(([m, p]) => list.some((x) => x.medium === m && (x.press || '') === p));
  return `
    <div class="card cr-result" data-cr-result="patches">
      <h2>Color test: what the scan read</h2>
      <p class="muted small">Each box shows the color read, with how light it is (1 is paper white), how much color it has, and how patchy it is.</p>
      <div class="cr-grid-wrap"><table class="cr-grid">
        <thead><tr><th></th>${hues.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(([m, pr, label]) => `<tr><th>${esc(label)}</th>${hues.map((h) => {
    const p = list.find((x) => x.medium === m && (x.press || '') === pr && x.hue === h);
    if (!p) return '<td></td>';
    return `<td class="cr-patch${p.paper ? ' paper' : ''}" data-patch="${esc(p.id)}"><i style="background:${hex(p.rgb)}"></i><code>${hex(p.rgb)}</code><small>light ${p.light.toFixed(2)}<br>color ${p.tint.toFixed(2)}<br>patchy ${p.rough.toFixed(2)}${p.paper ? '<br><b>reads as paper</b>' : ''}</small></td>`;
  }).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <button class="btn huge" data-cr="again">📷 Scan again</button>
    </div>`;
}

/** The numbers as rows: [label, value]. */
function numbers() {
  const r = C.result; const s = r.scan; const t = ALL.find((p) => p.id === s.page);
  const out = [];
  out.push(['Page read', s.ok ? `${t?.name || s.page} (page ${s.n})` : `none (${s.reason})`]);
  if (s.ok) out.push(['Black squares found', `${s.markers} of 5`]);
  const used = (s.frames || []).filter((f) => f.ok).length;
  out.push(['Pictures used', `${used} of ${r.frames}`]);
  out.push(['From', r.from]);
  out.push([r.from === 'live camera' ? 'Camera size' : 'Photo size', `${r.size[0]} × ${r.size[1]}${r.used && (r.used[0] !== r.size[0]) ? `, scanned at ${r.used[0]} × ${r.used[1]}` : ''}`]);
  if (r.grabMs !== undefined) out.push(['Holding still to grabbed', ms(r.grabMs)]);
  if (s.timings) out.push(['Time per step', Object.entries(s.timings).filter(([k]) => k !== 'total').map(([k, v]) => `${k} ${Math.round(v)}`).join(', ') + ' ms']);
  if (s.timings) out.push(['Scan time', ms(s.timings.total)]);
  if (r.wallMs !== undefined) out.push(['Wait on this device', ms(r.wallMs)]);
  if (s.ok && s.kind !== 'patches') {
    out.push(['Packed size', `${s.bytes} bytes`]);
    out.push(['Colors (look A)', `${s.lookA.pal.length}: ${s.lookA.pal.join(' ')}`]);
    out.push(['Part colors (look B)', Object.entries(s.lookB.colors).map(([k, v]) => `${k} ${v}`).join(', ')]);
    out.push(['Sprite size', `${s.lookA.w} × ${s.lookA.h}`]);
    out.push(['Name box', s.name ? (s.name.blank ? 'blank' : 'written') : 'none']);
    out.push(['Snack box', s.snack ? `drawn, ${s.snack.pal.length} colors` : 'nothing drawn']);
  }
  if (s.stats) {
    const st = [];
    if (s.stats.colored !== undefined) st.push(`colored ${pct(s.stats.colored)}`);
    if (s.stats.glare !== undefined) st.push(`shiny ${pct(s.stats.glare)}`);
    if (s.stats.paper !== undefined) st.push(`paper brightness ${s.stats.paper} of 255`);
    out.push(['Stats', st.join(', ')]);
  }
  out.push(['Warnings', s.warnings?.length ? s.warnings.map((w) => w.text).join(' ') : 'none']);
  return out;
}

function reportText() {
  const r = C.result; const s = r.scan; const d = r.at;
  const p2 = (n) => String(n).padStart(2, '0');
  const lines = ['Kid Quest, Craft House camera test', `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`];
  for (const [k, v] of numbers()) lines.push(`${k}: ${v}`);
  if (s.ok && s.kind === 'patches') {
    lines.push('Boxes (color, light, color amount, patchy, reads as paper):');
    for (const p of s.patches) lines.push(`  ${p.id}: ${hex(p.rgb)} rgb ${p.rgb.join(',')}, light ${p.light.toFixed(3)}, color ${p.tint.toFixed(3)}, patchy ${p.rough.toFixed(3)}${p.paper ? ', paper' : ''}`);
  }
  if (s.ok && s.frames) lines.push(`Frames: ${s.frames.map((f, i) => `${i + 1} ${f.ok ? `ok, ${f.found} squares` : 'no page'}`).join('; ')}`);
  lines.push(`Screen: ${window.innerWidth} × ${window.innerHeight} at ${window.devicePixelRatio || 1}x`);
  lines.push(`Browser: ${navigator.userAgent}`);
  return lines.join('\n');
}

function numbersHtml() {
  const text = reportText();
  return `
    <div class="card cr-numbers">
      <h2>The numbers</h2>
      <div class="cr-rows">${numbers().map(([k, v]) => `<div class="listen-row"><span>${esc(k)}</span><b data-num="${esc(k)}">${esc(v)}</b></div>`).join('')}</div>
      <div class="row wrap cr-copy">
        <button class="btn" data-cr="copy">📋 Copy report</button>
        <span class="small" data-copied>${C.copied === 'ok' ? 'Copied. Paste it into a chat.' : C.copied === 'fail' ? 'Copying is blocked here. Select all the text below and copy it.' : ''}</span>
      </div>
      <textarea class="cr-report" readonly ${C.copied === 'fail' ? '' : 'hidden'} rows="10" aria-label="Report">${esc(text)}</textarea>
    </div>`;
}

async function copyReport() {
  const text = reportText(); let ok = false;
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch { ok = false; }
  C.copied = ok ? 'ok' : 'fail';
  const el = root(); if (!el) return;
  const say = el.querySelector('[data-copied]'); const box = el.querySelector('.cr-report');
  if (say) say.textContent = ok ? 'Copied. Paste it into a chat.' : 'Copying is blocked here. Select all the text below and copy it.';
  if (box && !ok) { box.hidden = false; box.focus(); box.select(); }
}

// ---------- pictures in crisp pixels ----------

/**
 * A canvas showing RGBA pixels (w x h) at a whole number of device pixels each, as large as
 * fits `room` CSS pixels across (at most `most` device pixels a pixel), on `back` or clear.
 * The scaling is done here, pixel by pixel, so no browser smoothing can blur it.
 */
function pixelCanvas(rgba, w, h, room, most = 12, back = null) {
  const dpr = window.devicePixelRatio || 1;
  const k = Math.max(1, Math.min(most, Math.floor((room * dpr) / w)));
  const cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k;
  cv.style.width = `${(w * k) / dpr}px`; cv.style.height = `${(h * k) / dpr}px`;
  const img = new ImageData(w * k, h * k); const o = img.data; const bg = back ? [parseInt(back.slice(1, 3), 16), parseInt(back.slice(3, 5), 16), parseInt(back.slice(5, 7), 16)] : null;
  for (let y = 0; y < h * k; y += 1) {
    const sy = Math.floor(y / k);
    for (let x = 0; x < w * k; x += 1) {
      const s = 4 * (sy * w + Math.floor(x / k)); const d = 4 * (y * w * k + x);
      if (rgba[s + 3]) { o[d] = rgba[s]; o[d + 1] = rgba[s + 1]; o[d + 2] = rgba[s + 2]; o[d + 3] = 255; } else if (bg) { o[d] = bg[0]; o[d + 1] = bg[1]; o[d + 2] = bg[2]; o[d + 3] = 255; }
    }
  }
  cv.getContext('2d').putImageData(img, 0, 0);
  return cv;
}

function drawResult() {
  const el = root(); const s = C.result?.scan; if (!el || !s?.ok || s.kind === 'patches') return;
  for (const box of el.querySelectorAll('[data-sprite]')) {
    const look = box.dataset.sprite === 'B' ? s.lookB : s.lookA;
    box.replaceChildren(pixelCanvas(spriteRgba(look), look.w, look.h, box.clientWidth || 128, 12, PAPER));
  }
  const name = el.querySelector('[data-box="name"]');
  if (name && s.name) {
    const { w, h, bits } = s.name; const rgba = new Uint8ClampedArray(w * h * 4); const ink = [27, 20, 48]; const paper = [246, 239, 224];
    for (let j = 0; j < w * h; j += 1) { const c = bits[j >> 3] & (128 >> (j & 7)) ? ink : paper; rgba[4 * j] = c[0]; rgba[4 * j + 1] = c[1]; rgba[4 * j + 2] = c[2]; rgba[4 * j + 3] = 255; }
    name.replaceChildren(pixelCanvas(rgba, w, h, name.clientWidth || 96, 6));
  }
  const snack = el.querySelector('[data-box="snack"]');
  if (snack) snack.replaceChildren(s.snack ? pixelCanvas(spriteRgba(s.snack, null), s.snack.w, s.snack.h, Math.min(snack.clientWidth || 96, 200), 8, PAPER) : Object.assign(document.createElement('div'), { className: 'cr-empty' }));
  startWalk();
}

// ---------- the walk across the grass ----------

const GRASS = ['#3c8d2f', '#4fa83a', '#69c04a', '#2f6f27'];
function startWalk() {
  stopWalk();
  const box = root()?.querySelector('[data-walk]'); if (!box || !C.anim) return;
  const dpr = window.devicePixelRatio || 1; const W = Math.max(200, Math.floor((box.clientWidth || 320) * dpr));
  const f0 = C.anim.A.right.stand; const k = Math.max(1, Math.min(6, Math.floor(W / (f0.w * 2))));
  const ground = 12; const sky = 6; const H = (f0.h + sky + ground) * k;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.className = 'cr-strip';
  cv.style.width = `${W / dpr}px`; cv.style.height = `${H / dpr}px`;
  box.replaceChildren(cv);
  // the feet stand on the grass: the lowest drawn row of the standing frame
  let feet = f0.h - 1; outer: for (let y = f0.h - 1; y >= 0; y -= 1) for (let x = 0; x < f0.w; x += 1) if (f0.data[4 * (y * f0.w + x) + 3]) { feet = y; break outer; }
  const tiles = new Map();
  const tile = (f) => {   // a frame as a small canvas, drawn scaled with no smoothing
    if (!tiles.has(f)) { const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; c.getContext('2d').putImageData(new ImageData(f.data, f.w, f.h), 0, 0); tiles.set(f, c); }
    return tiles.get(f);
  };
  const cols = Math.floor(W / k); const top = sky + feet + 1;   // the grass's first row, in sprite pixels
  const grass = document.createElement('canvas'); grass.width = cols; grass.height = H / k;
  const gx = grass.getContext('2d');
  for (let x = 0; x < cols; x += 1) {
    const tuft = (x * 7 + (x >> 2) * 3) % 11 === 0 ? 2 : (x * 5) % 7 === 0 ? 1 : 0;
    for (let y = top - tuft; y < grass.height; y += 1) { gx.fillStyle = y < top ? GRASS[2] : y === top ? GRASS[2] : (y - top + x) % 9 === 0 ? GRASS[3] : y < top + 3 ? GRASS[1] : GRASS[0]; gx.fillRect(x, y, 1, 1); }
  }
  const most = cols - f0.w;
  const t = ALL.find((p) => p.id === C.result?.scan?.page); const still = Boolean(t) && !walks(t);   // it stands in the middle and blinks now and then
  const W8 = { x: still ? Math.max(0, most >> 1) : 0, dir: 1, i: 0, pause: 0, steps: 0 };
  const draw = () => {
    const cx = cv.getContext('2d'); cx.imageSmoothingEnabled = false;
    cx.clearRect(0, 0, W, H); cx.fillStyle = '#d7f0ff'; cx.fillRect(0, 0, W, top * k);
    cx.drawImage(grass, 0, 0, cols, grass.height, 0, 0, cols * k, grass.height * k);
    const set = C.anim[C.look][W8.dir > 0 ? 'right' : 'left'];
    const f = still ? (W8.i % 24 === 23 ? set.blink : set.stand) : W8.pause ? (W8.pause === 5 ? set.blink : set.stand) : set.walk[W8.i % 4];
    cx.drawImage(tile(f), 0, 0, f.w, f.h, W8.x * k, sky * k, f.w * k, f.h * k);
  };
  const step = () => {
    if (!cv.isConnected) { stopWalk(); return; }
    if (still) W8.i += 1;
    else if (W8.pause) {
      W8.pause -= 1;
      if (!W8.pause) W8.dir = -W8.dir;
    } else {
      W8.i += 1; W8.steps += 1; W8.x += W8.dir * STRIDE;
      if (W8.x >= most || W8.x <= 0) { W8.x = Math.max(0, Math.min(most, W8.x)); W8.pause = 10; }
    }
    draw();
  };
  draw();
  C.walk = W8; W8.timer = setInterval(step, STEP_MS);
}
function stopWalk() { if (C.walk) clearInterval(C.walk.timer); C.walk = null; }

