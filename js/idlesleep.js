// Sleep when left alone: for a screen that stays on all day, like the Raspberry Pi buddy station
// in kiosk mode. Switched on per device (Parents › Settings › "Sleep when left alone", or by
// opening the game with ?sleep=on, which this device then remembers), never for the family: the
// kids' tablet and the parents' phones are not touched by it.
//
// With it on, once nobody has touched the screen for the chosen minutes:
// - drowsy (DIM_MS): the map song fades out and the screen dims to just the buddy (or every
//   kid's buddy on the kids' picker), sleepy, in the middle of the dark screen;
// - asleep (half a minute later): the buddy nods off, its Z floating up, and the music stops. To keep the picture from burning into the screen,
//   the buddy drifts to a new spot every MOVE_MS, slowly.
// Any touch (or key) wakes it: the buddy jumps awake and the game comes back as it was, the map
// song too. The waking touch never reaches the game underneath.
//
// Nothing that is busy without touches ever sleeps: the piano timer and the piano watch, the
// listening test, the music studio, the Note-o-Matic, the composing desk, the buddy station,
// the NFC test page, the Craft House camera test and a how-to guide that is open (craftguides.js),
// nor a hidden page. A tabletop battle (battle.js) sleeps only after 15 minutes without a touch. While a guide is open the screen is also kept lit (keepAwake), whether
// sleeping when left alone is on or not: a kid follows it with crayons in hand, not touching. This is not bedtime:
// the station's bedtime (set by the parents, later) is its own thing.

import { state, ui, esc, kidById, dressed } from './ctx.js';
import { liveHtml, live, liveStart, feel } from './live.js';
import { dimMusic } from './music.js';

export const SLEEP_KEY = 'kidquest.idleSleep'; // this device only: { on, minutes }
export const MINUTES = [2, 5, 10, 15, 30];
const DEFAULT_MINUTES = 2; // Taylor, 2026-12-15
export const DIM_MS = 30_000; // dark and sleepy this long before the buddy nods off
const FADE_S = 5; // the music fades out and the screen darkens over this many seconds
export const MOVE_MS = 60_000; // the sleeping buddy drifts to a new spot this often
const BUSY = new Set(['timer', 'watch', 'listen', 'studio', 'lab', 'compose', 'station', 'nfc', 'craft']);

let cfg = load();
let phase = 'awake'; // 'awake' | 'drowsy' | 'asleep'
let lastTouch = performance.now();
let phaseAt = 0;
let fingerAt = performance.now(); // the last real touch (lastTouch also moves on while something busy is open)
const BATTLE_MS = 15 * 60_000; // a tabletop battle (battle.js) is played on the table: long waits between touches
let moveAt = 0;
let ticker = 0;
let $veil = null;
let resync = () => {};
let wakeLock = null;

function load() {
  let c = {};
  try { c = JSON.parse(localStorage.getItem(SLEEP_KEY) || '{}') || {}; } catch { /* none */ }
  return { on: Boolean(c.on), minutes: MINUTES.includes(c.minutes) ? c.minutes : DEFAULT_MINUTES };
}
function keep() {
  try { localStorage.setItem(SLEEP_KEY, JSON.stringify(cfg)); } catch { /* lasts while the app is open */ }
}

/** Whether the screen is asleep (app.js keeps the map song off while it is). */
export const asleep = () => phase === 'asleep';
/** This device's setting: { on, minutes }. */
export const sleepSetting = () => ({ ...cfg });

/** Turn sleeping when left alone on or off for this device, and/or change the minutes. */
export function setSleep(next = {}) {
  cfg = { ...cfg, ...next };
  if (!MINUTES.includes(cfg.minutes)) cfg.minutes = DEFAULT_MINUTES;
  cfg.on = Boolean(cfg.on);
  keep();
  lastTouch = performance.now();
  if (!cfg.on) wake(false);
  schedule();
  holdScreen();
}

/** Parents › Settings: the card for this device. */
export function sleepCard() {
  return `
    <div class="card idle-sleep-card">
      <h2>😴 Sleep when left alone</h2>
      <label class="row"><input type="checkbox" data-idle-sleep="on" ${cfg.on ? 'checked' : ''}> On for this device</label>
      <label class="block">After nobody touches the screen for
        <select data-idle-sleep="minutes">${MINUTES.map((m) => `<option value="${m}" ${cfg.minutes === m ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label>
      <small class="muted">For a screen that stays on all day, like the buddy station. The music fades out, the screen goes dark and the buddy falls asleep, drifting slowly around so nothing burns into the screen. A touch wakes it. Never while the piano timer, the studio or the buddy station is going. Only this device; the others aren't changed.</small>
    </div>`;
}

// a how-to guide on screen (not its shelf)
const guideUp = () => ui?.view === 'guides' && Boolean(ui.guideId);

function busy() {
  return document.visibilityState === 'hidden' || BUSY.has(ui.view) || guideUp()
    || (ui.view === 'battle' && performance.now() - fingerAt < BATTLE_MS);
}

/** Whose buddies sleep on screen: the kid whose screen it is, else every kid. */
function sleepers() {
  const kid = ui.view !== 'home' && ui.view !== 'parent' && kidById(ui.kidId);
  return (kid ? [kid] : state.kids).filter((k) => k?.buddy).slice(0, 4);
}

function veil() {
  if ($veil) return $veil;
  $veil = document.createElement('div');
  $veil.className = 'idle-veil';
  $veil.setAttribute('aria-label', 'Sleeping. Touch to wake.');
  $veil.innerHTML = '<div class="idle-bed"><div class="idle-buddies"></div></div>';
  // the touch that wakes it stays here: it never presses what is underneath
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  for (const t of ['click', 'pointerup', 'touchend', 'mousedown', 'mouseup']) $veil.addEventListener(t, stop, true);
  document.body.appendChild($veil);
  return $veil;
}

function putBuddies() {
  const v = veil();
  const kids = sleepers();
  v.dataset.count = String(kids.length);
  v.querySelector('.idle-buddies').innerHTML = kids.map((k) => `<div class="idle-buddy">${liveHtml(`sleep:${k.id}`, dressed(k), { background: false, feel: { sleep: 0.35, arousal: 0.2, valence: 0.35 }, label: `${esc(k.name)}'s buddy, asleep` })}</div>`).join('');
  liveStart();
  return kids;
}

function settle(level) {
  for (const k of sleepers()) feel(`sleep:${k.id}`, level === 1 ? { sleep: 1, arousal: 0.05, valence: 0.2 } : { sleep: 0.35, arousal: 0.2, valence: 0.35 });
}

/** A new spot for the sleeping buddies, well inside the screen, away from the last one. */
function drift(first = false) {
  const bed = veil().querySelector('.idle-bed');
  if (first) { bed.style.left = '50%'; bed.style.top = '50%'; return; }
  const was = [parseFloat(bed.style.left) || 50, parseFloat(bed.style.top) || 50];
  let x = 50; let y = 50;
  for (let i = 0; i < 8; i += 1) {
    x = 22 + Math.random() * 56;
    y = 25 + Math.random() * 50;
    if (Math.hypot(x - was[0], y - was[1]) > 15) break;
  }
  bed.style.left = `${x.toFixed(1)}%`;
  bed.style.top = `${y.toFixed(1)}%`;
}

function enter(next) {
  const now = performance.now();
  phase = next;
  phaseAt = now;
  const v = veil();
  if (next === 'drowsy') {
    if (!putBuddies().length) v.dataset.count = '0';
    drift(true);
    v.dataset.phase = 'drowsy';
    dimMusic(0, FADE_S);
  } else if (next === 'asleep') {
    v.dataset.phase = 'asleep';
    settle(1);
    moveAt = now + MOVE_MS;
    resync(); // the map song (and a record) stops
  }
}

/** Wake up (a touch). joy: the buddy jumps awake first. */
function wake(joy = true) {
  lastTouch = performance.now();
  if (phase === 'awake') return;
  const was = phase;
  phase = 'awake';
  dimMusic(1, 0.8);
  if ($veil) {
    if (joy) for (const k of sleepers()) { feel(`sleep:${k.id}`, { sleep: 0, arousal: 0.9, valence: 0.9 }); live(`sleep:${k.id}`).surprise(); }
    $veil.dataset.phase = 'waking';
    const v = $veil;
    setTimeout(() => { if (phase === 'awake' && v.dataset.phase === 'waking') { v.dataset.phase = ''; v.querySelector('.idle-buddies').innerHTML = ''; } }, joy ? 900 : 0);
  }
  if (was !== 'awake') resync(); // the map song comes back (and a battle's song is soft again)
  schedule();
}

function tick() {
  ticker = 0;
  if (!cfg.on) return;
  const now = performance.now();
  if (busy()) {
    if (phase !== 'awake') wake(false);
    lastTouch = now;
  } else if (phase === 'awake' && now - lastTouch >= cfg.minutes * 60_000) enter('drowsy');
  else if (phase === 'drowsy' && now - phaseAt >= DIM_MS) enter('asleep');
  else if (phase === 'asleep' && now >= moveAt) { drift(); moveAt = now + MOVE_MS; }
  schedule();
}

function schedule() {
  clearTimeout(ticker);
  ticker = cfg.on ? setTimeout(tick, 1000) : 0;
}

// The screen's own blanking would hide the sleeping buddy: with this on, ask to keep it lit.
async function holdScreen() {
  if (!cfg.on && !awake) { wakeLock?.release?.().catch(() => {}); wakeLock = null; return; }
  if (wakeLock || document.visibilityState !== 'visible' || !navigator.wakeLock?.request) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener?.('release', () => { wakeLock = null; });
  } catch { /* not allowed here: the screen may blank by itself */ }
}

let awake = false;
/**
 * Keep the screen lit while something is open that a kid follows without touching (app.js calls
 * it on every redraw: a how-to guide). Released again when it closes, unless sleeping when left
 * alone holds it anyway.
 */
export function keepAwake(on) {
  if (typeof document === 'undefined' || Boolean(on) === awake) return;
  awake = Boolean(on);
  holdScreen();
}
/** Whether keepAwake holds the screen now (for the tests). */
export const keptAwake = () => awake;

/** Start watching for touches. onChange: called when the screen falls asleep or wakes (app.js syncMusic). */
export function startIdleSleep(onChange) {
  if (typeof document === 'undefined') return;
  resync = onChange || resync;
  try {
    const q = new URLSearchParams(location.search).get('sleep');
    if (q === 'on' || q === '1') setSleep({ on: true });
    else if (q === 'off' || q === '0') setSleep({ on: false });
  } catch { /* no address */ }
  const touched = () => {
    fingerAt = performance.now();
    if (phase !== 'awake') wake(true); else lastTouch = performance.now(); };
  for (const t of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(t, touched, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { lastTouch = performance.now(); holdScreen(); });
  document.addEventListener('change', (e) => {
    const k = e.target.dataset?.idleSleep;
    if (k === 'on') setSleep({ on: e.target.checked });
    else if (k === 'minutes') setSleep({ minutes: Number(e.target.value) });
  });
  schedule();
  holdScreen();
}
