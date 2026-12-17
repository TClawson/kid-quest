// The Craft House's live camera view, shared by the parents' camera test (crafttest.js) and the
// kids' come-alive camera (craftlens.js). It sits over the whole app: the tablet's back camera
// full screen, the page's five black squares lit on the picture and on a little page as they are
// found, a short hint ("Move back a little", "Hold still..."), and once four or five squares hold
// still for half a second it grabs a few frames by itself: no shutter button. Under it, "Take a
// photo instead" (the camera app) and "Pick a photo" (the gallery). The screen is kept awake while
// it is open; the back gesture and its Back button close it; closing stops the camera's tracks.
// The grabbed frames are handed to the caller and nothing of them is kept here. The camera is
// asked to keep focusing by itself where it can (focusMode 'continuous'). While it is open the
// view keeps a small record of how the looks went (liveRecord: no pictures, only counts and
// times), which the parents' camera test puts in its report.
//
// One view for the whole app, opened by one caller at a time (an owner name), which says what the
// view says when the camera cannot be used (say), and gets the frames (onFrames), a chosen photo
// (onPhoto) and the Back (onBack).

import { toGrey, track, HINTS } from './pagescan.js';

const TRACK_W = 960;        // the live view looks at a copy this wide
const TRACK_MS = 200;       // and this often
const HOLD_MS = 500;        // the page holds still this long before frames are grabbed
const GRAB = 4;             // frames grabbed
const GRAB_GAP = 120;       // ms between them
const PHOTO_MAX = 2560;     // a photo's long side is shrunk to this before scanning

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** What the view says when the camera cannot be used, in a grown-up's words: [title, text] for each camera state (CAM.state). */
export const CAM_SAY = {
  refused: ['The camera is not allowed yet', 'That is OK. To scan live, allow the camera for Kid Quest: tap the lock or ⓘ next to the address in Chrome, or open Android Settings › Apps › Chrome › Permissions. Then tap Try again. A photo works too.'],
  none: ['No camera found', 'This device has no camera the game can use. You can still take a photo with another app or pick one below.'],
  busy: ['The camera is busy', 'Another app is using the camera. Close it, then tap Try again.'],
  paused: ['Camera paused', 'The live camera is off while you take a photo.'],
  error: ['The camera did not start', 'Tap Try again, or use a photo below.'],
};

// o: the open view's caller: { owner, say, title, details, onFrames, onPhoto, onBack }
const CAM = { open: false, el: null, stream: null, state: '', error: '', timer: 0, prev: null, readySince: 0, grabbing: false, wake: null, small: null, found: 0, o: null, log: null, focus: null };

/** What the camera is doing, for its callers' tests: { open, owner, state ('closed' when shut), found, grabbing, wake }. */
export function cameraState() {
  return { open: CAM.open, owner: CAM.open ? CAM.o?.owner || '' : '', state: CAM.open ? CAM.state : 'closed', found: CAM.found, grabbing: CAM.grabbing, wake: Boolean(CAM.wake) };
}

/** The two photo buttons: the camera app, and a photo already taken. */
export const fileButtons = () => `
      <label class="btn ghost cr-file" data-cr="take">📸 Take a photo instead<input type="file" accept="image/*" capture="environment" data-cr-file="camera app" hidden></label>
      <label class="btn ghost cr-file">🖼️ Pick a photo<input type="file" accept="image/*" data-cr-file="gallery" hidden></label>`;

function camHtml() {
  const say = (CAM.o?.say || CAM_SAY)[CAM.state];
  const hint = `<p class="cr-hint" data-cr-hint aria-live="polite">${CAM.state === 'starting' ? 'Starting the camera...' : ''}</p>`;
  return `
    <video class="cr-video" playsinline muted autoplay></video>
    <canvas class="cr-over"></canvas>
    <div class="cr-cam-top">
      <button class="btn ghost" data-cr="cam-close">◂ Back</button>
      <div class="cr-mini" aria-label="Black squares found">${['tl', 'tr', 'mid', 'bl', 'br'].map((id) => `<i class="cr-dot cr-${id}" data-dot="${id}"></i>`).join('')}</div>
      ${CAM.o?.title ? `<div class="cr-cam-words"><b class="cr-cam-title">${esc(CAM.o.title)}</b>${hint}</div>` : hint}
    </div>
    ${say ? `<div class="cr-cam-msg card" data-cam-msg="${CAM.state}">
      <h2>${esc(say[0])}</h2>
      <p class="small">${esc(say[1])}</p>
      ${CAM.error && CAM.o?.details !== false ? `<p class="muted small">${esc(CAM.error)}</p>` : ''}
      ${CAM.state === 'none' ? '' : `<button class="btn" data-cr="cam-retry">${CAM.state === 'paused' ? 'Use the live camera' : 'Try again'}</button>`}
    </div>` : ''}
    <div class="cr-cam-bottom">
      ${fileButtons()}
    </div>`;
}

function paintCam() {
  if (!CAM.el) return;
  const video = CAM.el.querySelector('video');
  const keep = video?.srcObject;
  CAM.el.dataset.camState = CAM.state;
  CAM.el.dataset.camOwner = CAM.o?.owner || '';
  CAM.el.innerHTML = camHtml();
  if (keep && CAM.state === 'live') { const v = CAM.el.querySelector('video'); v.srcObject = keep; v.play().catch(() => {}); }
}

/**
 * Opens the camera view over the app. o: {
 *   owner: who opened it (closeCamera and a caller's leaving close only their own),
 *   say: CAM_SAY in the caller's words, title: a line over the hints, details: false to leave out
 *     the browser's own error text,
 *   onFrames(frames, info): the grabbed frames (ImageData) once the view has closed, info
 *     { from: 'live camera', size, used, grabMs, live, record (liveRecord) },
 *   onPhoto(file, how): a photo was chosen in the view (how: 'camera app' or 'gallery'), the view closed,
 *   onBack(record): the view was closed with its Back button or the back gesture (record: liveRecord
 *     of the looks so far, or null when the camera never showed a picture),
 * }
 */
export async function openCamera(o = {}) {
  if (!CAM.el) {
    CAM.el = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cr-cam', hidden: true }));
    CAM.el.addEventListener('click', onClick);
    CAM.el.addEventListener('change', onChange);
  }
  const fresh = !CAM.open;
  CAM.o = o;
  CAM.open = true; CAM.el.hidden = false;
  document.documentElement.classList.add('cr-cam-open');
  if (fresh) history.pushState({ ...(history.state || {}), kqCraft: 'cam' }, '');
  takeWake();
  await startStream();
}

async function startStream() {
  stopStream();
  CAM.state = 'starting'; CAM.error = ''; CAM.prev = null; CAM.readySince = 0; CAM.found = 0; CAM.grabbing = false; CAM.log = null; CAM.focus = null;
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
  CAM.focus = await keepFocusing(stream);
  if (CAM.stream !== stream) return;
  CAM.log = { t0: performance.now(), size: [video.videoWidth, video.videoHeight], looks: 0, ms: 0, seen: null, page: null, ready: null, hints: {}, counts: [0, 0, 0, 0, 0, 0] };
  CAM.state = 'live';
  CAM.el.dataset.camState = 'live';
  setHint(HINTS.none);
  CAM.timer = setTimeout(tick, 0);
}

// Asks the camera to keep focusing by itself, where it can. Returns { can: the focus modes it has, now: the one it uses }.
async function keepFocusing(stream) {
  const vt = stream.getVideoTracks?.()[0];
  let can = []; let now = '';
  try {
    can = vt?.getCapabilities?.().focusMode || [];
    if (can.includes('continuous')) await vt.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
    now = vt?.getSettings?.().focusMode || '';
  } catch { /* focus stays as the camera has it */ }
  return { can: [...can], now };
}

/**
 * How the live looks went since the camera showed its picture, for a report: { size [w, h] of the
 * camera's picture, focus { can, now }, secs open, looks, msPerLook, seen (seconds to the first
 * black square), page (to the page found), ready (to holding still and ready), counts [looks that
 * saw 0 .. 5 squares], hints { hint: looks } }, or null.
 */
export function liveRecord() {
  const L = CAM.log; if (!L) return null;
  const at = (t) => (t === null ? null : Math.round((t - L.t0) / 100) / 10);
  return { size: L.size, focus: CAM.focus, secs: at(performance.now()), looks: L.looks, msPerLook: L.looks ? Math.round(L.ms / L.looks) : 0, seen: at(L.seen), page: at(L.page), ready: at(L.ready), counts: [...L.counts], hints: { ...L.hints } };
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

/** Closes the camera view (only when `owner` opened it, if given); the camera stops. */
export function closeCamera(owner) {
  if (!CAM.open || (owner && CAM.o?.owner !== owner)) return;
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
    const t0 = performance.now();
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
    const L = CAM.log;
    if (L) {
      L.looks += 1; L.ms += now - t0; L.counts[Math.min(5, t.markers.length)] += 1; L.hints[t.hint] = (L.hints[t.hint] || 0) + 1;
      if (t.markers.length && L.seen === null) L.seen = now;
      if (t.corners && L.page === null) L.page = now;
      if (t.ready && L.ready === null) L.ready = now;
    }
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
  const grabMs = performance.now() - readyAt; const live = CAM.found; const o = CAM.o; const record = liveRecord();
  CAM.el.classList.remove('cr-flash');
  closeCamera();
  await o?.onFrames?.(frames, { from: 'live camera', size: [vw, vh], used: [vw, vh], grabMs, live, record });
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

/**
 * A photo file as one frame to scan, its long side shrunk to PHOTO_MAX: { frame (ImageData),
 * size: [w, h] of the photo, used: [w, h] scanned }, or null when it is not a picture.
 */
export async function readPhoto(file) {
  if (!file) return null;
  let img;
  try {
    img = await createImageBitmap(file);
  } catch {
    img = await new Promise((done) => { const im = new Image(); const url = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(url); done(im); }; im.onerror = () => { URL.revokeObjectURL(url); done(null); }; im.src = url; });
  }
  const iw = img?.width || 0; const ih = img?.height || 0;
  if (!iw || !ih) return null;
  const s = Math.min(1, PHOTO_MAX / Math.max(iw, ih)); const w = Math.round(iw * s); const h = Math.round(ih * s);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, w, h);
  img.close?.();
  return { frame: cx.getImageData(0, 0, w, h), size: [iw, ih], used: [w, h] };
}

// ---------- events ----------

function onClick(e) {
  const b = e.target.closest('[data-cr]'); if (!b) return;
  const what = b.dataset.cr;
  if (what === 'cam-close') { const o = CAM.o; const record = liveRecord(); closeCamera(); o?.onBack?.(record); }
  else if (what === 'cam-retry') startStream();
  else if (what === 'take' && CAM.open && CAM.stream) { stopStream(); CAM.state = 'paused'; paintCam(); }   // the camera app needs the camera
}

function onChange(e) {
  const input = e.target.closest('[data-cr-file]'); if (!input) return;
  const file = input.files?.[0]; const how = input.dataset.crFile;
  input.value = '';
  if (!file) return;
  const o = CAM.o;
  closeCamera();
  o?.onPhoto?.(file, how);
}

window.addEventListener('popstate', () => { if (CAM.open) { const o = CAM.o; const record = liveRecord(); hideCam(); o?.onBack?.(record); } });
globalThis.document?.addEventListener('visibilitychange', () => { if (CAM.open && document.visibilityState === 'visible') takeWake(); });
