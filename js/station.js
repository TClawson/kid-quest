// The buddy station: a parent's Android phone, brought into the kids' room at chore time and
// taken out again (Taylor's rule: no internet-connected phone is left on and unlocked in the
// kids' room), or a Raspberry Pi with a touch screen and a USB token reader (usbreader.js). Kids
// tap printed chore tokens (NFC tags) on it.
//
// - Parents › Settings › Buddy station (stationCard): a small card, how many tokens are linked and
//   the reader's state in one line, "Tokens" and "Start the station".
// - Parents › Settings › Buddy station › Tokens (viewTokens, ui.view 'tokens'), the Chore tokens
//   screen: check what a token is linked to, and, one kid at a time (a row of kid chips), link
//   each token to one of that kid's chores and set each chore's song length (the chores with a
//   token first, the others behind "Add a token for another chore"); switch "Tokens work on any
//   screen of the game" on or off for this device. A timer chore (piano practice) links like any
//   other, with no song length: its token starts the piano timer. A token tapped here without
//   Link or Check a token is Parents' ("Close Parents first").
// - The station screen (viewStation): the kids' buddies resting on a dark screen. The first tap
//   of a token starts that chore and a work song (a placeholder: the kid's map song, with a soft
//   chime over its last part); the buddy does the chore in a scene inside a ring in the kid's
//   colour that fills as the song's time runs (like the piano timer's). The second tap, 20 seconds
//   or more later, checks the chore off as the kid's own "I did it" would, with by: 'token', and
//   the party card shows the scene's finish beat. When the song's time is up a chime plays, the
//   ring stays full and glows softly, and the music keeps going (the buddy still working) until
//   the second tap; 10 minutes past it (OVER_MS) with no tap the music stops and the buddy hums
//   and waits. Nothing nags. Two kids can work at once; one song plays (songLead: the first
//   started that still has time, else the first started that isn't quiet yet).
// - Chore scenes (stationscenes.js): every chore in play has one. A chore linked to a house role
//   with a scene of its own (the bed, either brushing, getting dressed, pajamas, clothes, the
//   floor, books, the shower, vacuuming, dusting: houseRole + sceneFor) shows the buddy doing that
//   chore in its own room; any other chore (no house link) shows the general helper scene
//   (GENERIC: the buddy busy with a broom and a sticker strip). 'work' while the song lasts,
//   'over' (humming along), 'quiet' (resting by the chore), and at the second tap the party card
//   shows the scene's finish beat in a full ring. A 64 x 64 canvas at a whole number of CSS px per
//   art pixel (4 for one kid on a phone, 3 for two), clipped by the round hole; sceneLoop redraws
//   them 12 times a second (finding the canvases afresh, since render rebuilds the page), only
//   when the frame changes and never while the page is hidden. Only the resting buddies are live
//   (live.js) buddies.
//
// The station opens two ways:
// - Locked (a parent's Start on the card): for handing the phone to a kid. Leaving takes the
//   parent PIN (app.js 'station-exit'), it never closes by itself, and it opens no other screen.
// - A visit (tokens on any screen): with the device switch on (the default; kept on this device
//   only, under ANYWHERE_KEY), once a token is linked, the device's reader is there (Web NFC, or
//   the USB token reader) and its permission is already 'granted' (NFC allowed; the USB reader
//   picked once and plugged in), the game reads tokens on every screen without asking for anything
//   (the NFC prompt and Chromium's USB device picker only ever come from a parent's tap: Link,
//   Check a token, Connect the token reader, or the station's Start listening / Connect). A fresh tap (the five-second rule) of a token whose chore can start, or
//   finish, remembers the screen (visit: the view, the kid, the scroll), opens the station and
//   takes the tap there as the station always does. Its ✕ goes back without the PIN; chores in
//   play stay in play (rebuilt from the day's records, as always), so a later second tap from any
//   screen jumps back in and celebrates. Once the party card is over and nothing is in play
//   (visitOver), the game goes back to that screen by itself; with another kid's chore still in
//   play it stays. A screen that can't come back (the kid is gone) gives home. The village music
//   stops when the station opens and comes back with the screen (app.js syncMusic); the screen is
//   kept awake as in the locked station. Sound can't start before the page has been touched once:
//   while the audio is held back the station says "Touch the screen for sound" and the first
//   touch starts it.
//   A timer chore's token (piano practice) never opens the station: a fresh tap whose chore can
//   start, on a screen that jumps, opens that kid's piano timer and starts it, as the kid's own
//   tap on the chore and "Start practice" would (openTimer; the timer carries on from the
//   seconds it already has, and checks the chore off by itself when the minutes are done). The
//   locked station only waves at it ("starts from your own screen") and saves nothing.
//   Which screens jump, ignore a token or say why not is stationrules.js tapScreen: home, a kid's
//   village and the buddy shop jump; the piano timer, the listening screen, the piano watch and
//   the NFC test page ignore it; Parents, a game or a dialog that's open, the music studio, the
//   Note-o-Matic, the composing desk, the songbook and setup say "finish this first". An unlinked
//   token, a chore already done or not on today's list, a second tap too soon, another chore in
//   play for that kid, or a family copy that's behind: a short toast, in the station's words.
//
// One reader (reader.js: the phone's NFC, nfc.js, or the USB token reader, usbreader.js, on the
// Raspberry Pi station, which has no NFC), one way in. The Chore tokens screen reads while a parent links or checks
// a token (until the screen is left); the station reads while it is open; otherwise the game's listener reads (syncReader decides after
// each redraw and whenever the reader or the permission changes). On the NFC test page the
// game's listener stops, as that page keeps its own reader; it starts again after.
// Every tap comes in through onTap(serial), so a WiFi reader can feed the same screen later.
// The rules live in stationrules.js. A tap saves only that chore's record for the day,
// and a finished chore the day's chore list with it (for the history).
// Station mode and the chores in play are kept in this module only: nothing about the station
// goes to the family, and closing the app ends it (in-play chores come back from the records).

import { state, ui, save, render, keepTodaysLists, today, esc, kidById, taskById, liveKey, dressed, toast, cloud, cloudCfg, kidTheme, $modal } from './ctx.js';
import { applyTaskChange, entryFor, tasksForDay } from './logic.js';
import { sounds, confetti } from './fx.js';
import { liveHtml, live } from './live.js';
import { houseRole } from './houserules.js';
import { sceneFor, drawScene, GENERIC } from './stationscenes.js';
import { startMusic, stopMusic, musicContext, isMusicPlaying, muffleMusic } from './music.js';
import { stopRecord } from './turntable.js';
import { readerSupported, readerState, readerPermission, startReader, startReaderIfAllowed, stopReader, freshReader, onReaderChange } from './reader.js';
import { startTimer, startEars, wakeEars } from './timer-ui.js';
import {
  SONG_MINUTES, defaultSong, linkable, isTimerChore, findToken, tokensFor, linkToken, unlinkToken, setSong,
  freshTap, inPlayFrom, decideTap, songProgress, songLead, sceneTiming, sceneSeed,
  tapScreen, outsideTap, visitOver, backView, finishRecord,
} from './stationrules.js';

const PARTY_MS = 5000;
const MSG_MS = 4000;
/** How long a second tap too soon keeps its "I finished" button up. */
const SOON_MS = 12000;
const CHIME_EVERY = 2000;
/** The chore scenes are drawn at 12 frames a second (stationscenes.js). */
const SCENE_FRAME = 1000 / 12;
/** This device's "Tokens work on any screen of the game" switch: '0' when off (on unless switched off). */
const ANYWHERE_KEY = 'kidquest.tokensAnywhere';

function readAnywhere() {
  try { return globalThis.localStorage?.getItem(ANYWHERE_KEY) !== '0'; } catch { return true; }
}

const S = {
  // the station screen
  day: '',
  playing: new Map(), // kidId -> { serial, task, startedAt, song }
  phases: new Map(),  // kidId -> the phase last drawn ('playing' | 'over' | 'quiet'): the end chime and redraws
  reads: new Map(),   // serial -> last reading (the five-second rule)
  party: null,        // { kidId, task, at, until, flourish, pending, startedAt }
  msg: null,          // { kidId, text, until }
  tick: 0,
  anim: 0,            // the chore scenes' frame loop (requestAnimationFrame)
  chimeAt: 0,
  wake: null,
  wantWake: false,
  visit: null,        // { view, kidId, scrollY }: the screen a visit goes back to; null in the locked station
  // tokens on any screen
  anywhere: readAnywhere(), // this device's switch
  anyTried: false,    // the game's listener tried to start: no new try until the page shows again
  permAsked: false,   // the NFC permission was looked up (never asked for) for the game's listener
  anyWatch: null,
  // the Chore tokens screen (Parents › Settings › Buddy station › Tokens) and the Settings card
  cardOn: false,      // the screen is reading (Link, or Check a token)
  linkWant: null,     // { kidId, taskId } while waiting for a token to link
  cardReads: new Map(),
  last: null,         // { serial, text } what the latest token on the screen is
  unwatch: null,
  tokKid: null,       // the kid the screen shows (null: tokensKid picks)
  addOpen: null,      // the "Add a token for another chore" list: true/false once a parent opened or closed it (null: open when the kid has no token)
  howOpen: false,     // "How the station works" is open
  settingsY: 0,       // where Settings was scrolled when the screen opened
  permLooked: false,  // the reader's permission was looked up for the status line
};

const todayIds = (kid) => tasksForDay(state, kid, today(), today()).map((t) => t.id);
const recordsOf = (kid) => entryFor(state, kid.id, today())?.tasks || {};
const behind = () => Boolean(cloudCfg) && !cloud?.gotState;
const taskName = (kid, taskId) => {
  const t = taskById(kid, today(), taskId);
  return t ? `${t.icon || ''} ${t.name}`.trim() : 'a chore that\'s gone';
};

// ---------- Parents › Settings › Buddy station, and Parents › Chore tokens ----------

/** How many tokens are linked, and for how many kids: { tokens, kids }. */
function linkedCount() {
  let tokens = 0;
  let kids = 0;
  for (const k of state.kids) {
    const n = Object.keys(k.tokens || {}).length;
    tokens += n;
    if (n) kids += 1;
  }
  return { tokens, kids };
}

/** "9 tokens linked for 3 kids", "No tokens linked yet". */
function linkedWords({ tokens, kids }) {
  if (!tokens) return 'No tokens linked yet';
  return `${tokens} ${tokens === 1 ? 'token' : 'tokens'} linked for ${kids} ${kids === 1 ? 'kid' : 'kids'}`;
}

/** The reader's state in a few words (the card's status line, the top of the Chore tokens screen). */
function readerWords(r) {
  if (r.kind === 'usb') {
    if (r.scanning) return 'Reader connected';
    if (r.known && r.error) return 'Reader not found';
    return r.perm === 'granted' ? 'Reader plugged in' : 'Reader not connected yet';
  }
  if (r.scanning) return 'NFC reading';
  if (r.perm === 'denied') return 'NFC blocked';
  if (r.perm === 'granted') return 'NFC ready';
  return 'NFC not allowed yet';
}

/**
 * The Buddy station card in Parents › Settings: one status line, "Tokens" (the Chore tokens
 * screen, viewTokens, where tokens are linked) and Start. It never reads tokens itself.
 */
export function stationCard() {
  if (!readerSupported()) {
    return `
    <div class="card station-card" data-station-card="unsupported">
      <h2>🧸 Buddy station</h2>
      <p class="muted small">${esc(CANT_READ)}</p>
    </div>`;
  }
  if (behind()) {
    return `
    <div class="card station-card" data-station-card="waiting">
      <h2>🧸 Buddy station</h2>
      <p class="muted small">Opens once this phone has the family's latest copy.</p>
    </div>`;
  }
  const count = linkedCount();
  return `
    <div class="card station-card" data-station-card="ready">
      <h2>🧸 Buddy station</h2>
      <p class="bs-status" data-station-status>${esc(linkedWords(count))} · <span class="muted">${esc(readerWords(readerState()))}</span></p>
      <div class="bs-card-btns">
        <button class="btn ghost" data-action="station-tokens">🔗 Tokens</button>
        <button class="btn" data-action="station-start" ${count.tokens ? '' : 'disabled'}>▶ Start the station</button>
      </div>
      ${count.tokens ? '' : '<p class="muted small">Link a token first.</p>'}
    </div>`;
}

/** The kid whose chores the Chore tokens screen shows: the one picked, else the first with a token linked, else the first. */
function tokensKid() {
  return kidById(S.tokKid) || state.kids.find((k) => Object.keys(k.tokens || {}).length) || state.kids[0] || null;
}

/** Whether the chores without a token are listed: as the parent left it, else open only when none of the kid's chores has one. */
function addListOpen(kid) {
  return S.addOpen ?? !kid?.tasks.some((t) => linkable(t) && tokensFor(kid, t.id).length);
}

/** Parents › Settings › Buddy station › Tokens: linking tokens to chores, one kid at a time. */
export function viewTokens() {
  let body;
  if (!readerSupported()) body = `<div class="card"><p class="muted small">${esc(CANT_READ)}</p></div>`;
  else if (behind()) body = '<div class="card" data-station-tokens-waiting><p class="muted small">Opens once this phone has the family\'s latest copy.</p></div>';
  else body = tokensBody();
  return `
    <div class="screen tokens">
      <header class="top row">
        <button class="btn ghost round" data-action="station-tokens-back" aria-label="Back to Settings">←</button>
        <h1 class="grow">Chore tokens</h1>
      </header>
      ${body}
    </div>`;
}

function tokensBody() {
  const r = readerState();
  const usb = r.kind === 'usb';
  // the USB reader: "Connect the token reader" (the one tap that may bring up the browser's device
  // picker) until one was allowed; once one was connected and is gone, its state and the same button
  const connect = usb && !r.scanning && (r.perm !== 'granted' || r.known);
  const reading = S.cardOn && r.scanning;
  const want = S.linkWant && kidById(S.linkWant.kidId);
  const kid = tokensKid();
  const count = linkedCount();
  const chips = state.kids.map((k) => {
    const n = Object.keys(k.tokens || {}).length;
    const on = k.id === kid?.id;
    return `<button class="bs-chip ${on ? 'on' : ''}" data-action="station-kid" data-kid="${k.id}" aria-pressed="${on}" style="--kid:${esc(k.color || '#5b4bdb')}"><b>${esc(k.name)}</b><span class="bs-count" aria-label="${n} ${n === 1 ? 'token' : 'tokens'}">${n}</span></button>`;
  }).join('');
  return `
    <div class="bs-tokens" data-station-tokens>
      <div class="card bs-top">
        <p class="bs-reader-line" data-station-reader>${usb ? '🔌' : '📡'} ${esc(readerWords(r))} · <span class="muted">${esc(linkedWords(count))}</span></p>
        ${want
    ? `<p class="bs-hold" data-station-hold><b>Hold the token for ${esc(want.name)}'s ${esc(taskName(want, S.linkWant.taskId))} ${usb ? ' on the reader' : ' to the back of the phone'}…</b></p>`
    : reading ? '<p class="muted small" data-station-reading>📡 Tap any token to see what it\'s linked to.</p>' : ''}
        ${S.last ? `<p class="bs-last" data-station-last>${esc(S.last.text)}</p>` : ''}
        ${r.error ? `<p class="listen-error">${esc(r.error)}</p>` : ''}
        ${!reading && !want && connect ? `<button class="btn ${r.perm === 'granted' || r.known ? 'ghost' : ''}" data-action="station-connect" ${r.starting ? 'disabled' : ''}>🔌 Connect the token reader</button>` : ''}
        ${!reading && !want && !connect ? '<button class="btn ghost" data-action="station-read">📡 Check a token</button>' : ''}
      </div>
      <div class="bs-main">
        ${kid ? `<div class="bs-chips" role="group" aria-label="Whose chores">${chips}</div>${kidTokens(kid)}` : '<div class="card"><p class="muted small">Add kids first.</p></div>'}
      </div>
      <div class="card bs-more">
        <label class="row bs-anywhere"><input type="checkbox" data-station-anywhere ${S.anywhere ? 'checked' : ''}> Tokens work on any screen of the game</label>
        <p class="muted small bs-anywhere-note" data-station-anywhere-note>${anywhereNote(r, count.tokens > 0)}</p>
        <details class="bs-how" data-station-how ${S.howOpen ? 'open' : ''}>
          <summary>How the station works</summary>
          <p class="muted small">${usb ? HOW_USB : HOW_NFC}</p>
        </details>
      </div>
    </div>`;
}

/** One kid's chores on the Chore tokens screen: those with a token first, then the rest behind "Add a token for another chore". */
function kidTokens(kid) {
  const tasks = kid.tasks.filter(linkable);
  if (!tasks.length) return `<div class="card bs-kid" data-station-kid="${kid.id}"><p class="muted small">No chores a token can stand for.</p></div>`;
  const linked = tasks.filter((t) => tokensFor(kid, t.id).length);
  const rest = tasks.filter((t) => !tokensFor(kid, t.id).length);
  const open = addListOpen(kid);
  const waitingOn = (task) => S.linkWant?.kidId === kid.id && S.linkWant?.taskId === task.id;
  const rows = linked.map((task) => {
    const serials = tokensFor(kid, task.id);
    const song = kid.tokens[serials[0]].song;
    const data = `data-kid="${kid.id}" data-task="${task.id}"`;
    return `<div class="bs-link linked" ${data}>
        <span class="ic" aria-hidden="true">${esc(task.icon || '•')}</span>
        <span class="tx"><b>${esc(task.name)}</b>${serials.length > 1 ? `<small>🔗 ${serials.length} tokens</small>` : ''}</span>
        <span class="bs-ctl">
          ${isTimerChore(task)
    ? '<span class="bs-song" data-station-timer>⏱ Starts the timer</span>'
    : `<select class="bs-song" data-station-song ${data} aria-label="Song length for ${esc(task.name)}">${SONG_MINUTES.map((m) => `<option value="${m * 60}" ${song === m * 60 ? 'selected' : ''}>${m} min</option>`).join('')}${SONG_MINUTES.includes(song / 60) ? '' : `<option value="${song}" selected>${Math.round(song / 6) / 10} min</option>`}</select>`}
          ${waitingOn(task)
    ? '<button class="btn ghost mini" data-action="station-link-cancel">Cancel</button>'
    : `<button class="btn ghost mini" data-action="station-link" ${data}>Link another</button>`}
        </span>
        <button class="bs-unlink" data-action="station-unlink" ${data} aria-label="Unlink the token for ${esc(task.name)}">✕</button>
      </div>`;
  }).join('');
  const add = rest.length ? `
      <button class="bs-add" data-action="station-add" aria-expanded="${open}">
        <span class="grow">＋ Add a token for another chore</span><small class="muted">${rest.length} ${rest.length === 1 ? 'chore' : 'chores'}</small><span class="chev" aria-hidden="true">${open ? '▲' : '▼'}</span>
      </button>
      ${open ? `<div class="bs-add-list" data-station-add-list>${rest.map((task) => {
    const data = `data-kid="${kid.id}" data-task="${task.id}"`;
    return `<div class="bs-link" ${data}>
          <span class="ic" aria-hidden="true">${esc(task.icon || '•')}</span>
          <span class="tx"><b>${esc(task.name)}</b></span>
          <span class="bs-ctl">${waitingOn(task)
    ? '<button class="btn ghost mini" data-action="station-link-cancel">Cancel</button>'
    : `<button class="btn mini" data-action="station-link" ${data}>Link</button>`}</span>
        </div>`;
  }).join('')}</div>` : ''}` : '';
  return `<div class="card bs-kid" data-station-kid="${kid.id}" style="--kid:${esc(kid.color || '#5b4bdb')}">
      ${rows || `<p class="muted small bs-none">No tokens linked for ${esc(kid.name)} yet.</p>`}
      ${add}
    </div>`;
}

const CANT_READ = 'This device can\'t read chore tokens. The buddy station works in Chrome on an Android phone with NFC, or in Chrome on a computer with the USB token reader plugged in.';
const HOW_NFC = 'Bring this phone into the room at chore time. A kid taps a chore token once to start it with a song, and again when it\'s done. A piano timer\'s token starts the timer instead, from any screen of the game (not the station). Pin the app (Android\'s app pinning) before handing the phone over; leaving the station takes the parent PIN.';
const HOW_USB = 'The token reader stays plugged into this computer. A kid holds a chore token on the reader once to start it with a song, and again when it\'s done. A piano timer\'s token starts the timer instead, from any screen of the game (not the station). Leaving the station takes the parent PIN.';

/** Under the switch: what it does, and what it still waits for on this device. */
function anywhereNote(r, linked) {
  if (!S.anywhere) return 'Off: tokens are read only on the station and here.';
  if (r.kind === 'usb') {
    if (!r.scanning && r.known && r.error) return 'The reader is unplugged. Plug it back in and tokens work again by themselves.';
    if (r.perm !== 'granted' && !r.scanning) return 'Tap Connect the token reader once; then a kid can tap a token on any screen to start a chore.';
    if (!linked) return 'Link a token first.';
    return 'On this device only. The piano timer and listening screens ignore tokens.';
  }
  if (r.perm === 'denied') return 'NFC is blocked for this app. Allow it in Chrome\'s site settings (the lock or ⓘ next to the address).';
  if (r.perm !== 'granted') return 'Tap Check a token once to allow NFC; then a kid can tap a token on any screen to start a chore.';
  if (!linked) return 'Link a token first.';
  return 'On this phone only. The piano timer and listening screens ignore tokens.';
}

/**
 * After each redraw. The Chore tokens screen reads only from the parent's tap (Link, or Check a
 * token), never just by opening it; while it or the Settings card shows, a change in the reader
 * redraws it. Once the screen is gone, its reading ends and the game's own listener takes the
 * reader back (syncReader).
 */
export function mountStationCard(root) {
  if (ui.view === 'station') { drawScenes(Date.now()); return; } // the station's fresh scene canvases, before they show blank
  const screen = root.querySelector('[data-station-tokens]');
  const card = root.querySelector('[data-station-card="ready"]');
  if (!screen && (S.linkWant || S.cardOn || S.last)) { S.cardOn = false; S.linkWant = null; S.last = null; }
  if (screen && !screen.dataset.live) {
    screen.dataset.live = '1';
    screen.addEventListener('change', onCardChange);
    // <details> is redrawn with the page: remember whether the parent opened it (its toggle event
    // doesn't bubble and comes a moment later, so the tap on its summary counts too)
    screen.addEventListener('toggle', (e) => { if (e.target.matches?.('[data-station-how]')) S.howOpen = e.target.open; }, true);
    screen.addEventListener('click', (e) => {
      const how = e.target.closest('[data-station-how] > summary')?.parentElement;
      if (how) S.howOpen = !how.open;
    });
  }
  if (screen || card) {
    if (!S.permLooked) { S.permLooked = true; readerPermission(); } // looked up for the status line, never asked for
    if (!S.unwatch) S.unwatch = onReaderChange(() => render());
  } else if (S.unwatch) { S.unwatch(); S.unwatch = null; }
  syncReader();
}

function onCardChange(e) {
  const box = e.target.closest('[data-station-anywhere]');
  if (box) { setAnywhere(box.checked); return; }
  const sel = e.target.closest('[data-station-song]');
  if (!sel) return;
  const kid = kidById(sel.dataset.kid);
  if (kid && setSong(kid, sel.dataset.task, Number(sel.value))) { save(); render(); }
}

function onCardRead(serial, at) {
  const fresh = freshTap(S.cardReads, serial, at);
  if (S.linkWant) {
    const { kidId, taskId } = S.linkWant;
    const kid = kidById(kidId);
    const task = kid?.tasks.find((t) => t.id === taskId);
    S.linkWant = null;
    if (!kid || !task) { render(); return; }
    const was = findToken(state.kids, serial);
    const moved = was && (was.kid.id !== kidId || was.link.task !== taskId) ? ` (moved from ${was.kid.name}'s ${taskName(was.kid, was.link.task)})` : '';
    linkToken(state.kids, kidId, serial, taskId, was?.kid.id === kidId && was.link.task === taskId ? undefined : defaultSong(task));
    save();
    sounds.task();
    S.last = { serial, text: `✓ Linked to ${kid.name}'s ${taskName(kid, taskId)}${moved}.` };
    render();
    return;
  }
  if (!fresh) return;
  const found = findToken(state.kids, serial);
  sounds.tap();
  const timer = found && isTimerChore(taskById(found.kid, today(), found.link.task));
  S.last = { serial, text: found
    ? `That token is ${found.kid.name}'s ${taskName(found.kid, found.link.task)} (${timer ? 'it starts the timer' : `${Math.round((found.link.song || 120) / 6) / 10} min song`}).`
    : 'That token isn\'t linked to anything yet.' };
  render();
}

/** Check a token (and Connect the token reader): the screen reads, from the parent's tap. */
async function checkToken() {
  S.cardOn = true;
  // from the parent's tap, so Chrome may ask for NFC (or show its USB device picker) here; a
  // reading the game already runs is handed over
  const ok = await startReader(onCardRead);
  if (!ok) S.cardOn = false;
  render();
}

export const stationActions = {
  'station-tokens': () => {
    S.settingsY = window.scrollY;
    S.tokKid = null; S.addOpen = null;
    ui.view = 'tokens';
    render();
    window.scrollTo(0, 0);
  },
  'station-tokens-back': () => {
    ui.view = 'parent'; ui.tab = 'settings';
    render();
    window.scrollTo(0, S.settingsY || 0);
  },
  'station-kid': (el) => { S.tokKid = el.dataset.kid; S.addOpen = null; render(); },
  'station-add': () => { S.addOpen = !addListOpen(tokensKid()); render(); },
  'station-link': async (el) => {
    const kid = kidById(el.dataset.kid);
    S.linkWant = { kidId: el.dataset.kid, taskId: el.dataset.task };
    if (kid) {
      S.tokKid = kid.id;
      if (!tokensFor(kid, el.dataset.task).length) S.addOpen = true; // the list stays open for the next chore
    }
    S.last = null;
    S.cardOn = true;
    render();
    // from the parent's tap, so Chrome may ask for NFC (or show its USB device picker) here
    if (!(await startReader(onCardRead))) { S.linkWant = null; S.cardOn = false; render(); }
  },
  'station-link-cancel': () => { S.linkWant = null; render(); },
  'station-read': () => checkToken(),
  // the USB reader: Chromium's device picker may come up here; once connected the screen checks tokens
  'station-connect': () => checkToken(),
  'station-unlink': (el) => {
    const kid = kidById(el.dataset.kid);
    if (!kid) return;
    for (const serial of tokensFor(kid, el.dataset.task)) unlinkToken(state.kids, serial);
    save();
    S.last = { serial: '', text: `Unlinked ${kid.name}'s ${taskName(kid, el.dataset.task)}.` };
    render();
  },
  'station-start': () => openStation(),
  'station-allow': () => { startReader(onTap); },
  // "I finished" under a second tap too soon: the chore checks off as a later second tap would
  'station-finish': (el) => {
    const kid = kidById(el.dataset.kid);
    const p = kid && S.playing.get(kid.id);
    if (ui.view !== 'station' || !p || p.task !== el.dataset.task) { S.msg = null; render(); return; }
    const now = Date.now();
    const t = today();
    finishChore(kid, t, p.task, finishRecord(taskById(kid, t, p.task), now, p.startedAt), now);
    render();
  },
};

// ---------- the station screen ----------

/**
 * Open the station screen: locked, from the parent's tap on Start; or as a visit (back: the
 * screen to go back to, { view, kidId, scrollY }) from a token tapped elsewhere in the game.
 */
export function openStation({ back = null } = {}) {
  if (behind()) { toast('Waiting for the family\'s latest copy first.'); return; }
  S.unwatch?.(); S.unwatch = null;
  S.linkWant = null; S.last = null; S.cardOn = false;
  S.visit = back;
  // the village's music (or the house's turntable) stops here and comes back with the screen
  // (app.js syncMusic); the work song starts afresh
  stopMusic();
  stopRecord();
  muffleMusic(false);
  S.day = today();
  S.playing = inPlayFrom(state.kids, recordsOf, todayIds);
  S.phases = new Map();
  S.reads = new Map();
  S.party = null; S.msg = null;
  // the parent's tap lets sound play later, when a token (not a tap) starts a song; a visit opened
  // by a token may find sound still held back until the page is touched (soundHeld)
  try {
    const ac = musicContext();
    ac?.resume?.().catch?.(() => {});
    if (ac && !ac.kqStation) { ac.kqStation = true; ac.addEventListener?.('statechange', onSoundChange); }
  } catch { /* no sound */ }
  sounds.tap();
  ui.view = 'station';
  S.unwatch = onReaderChange(() => { if (ui.view === 'station') render(); });
  startReaderIfAllowed(onTap);
  S.wantWake = true;
  takeWake();
  clearInterval(S.tick);
  S.tick = setInterval(tick, 500);
  cancelAnimationFrame(S.anim);
  S.anim = requestAnimationFrame(sceneLoop);
  render();
  window.scrollTo(0, 0);
}

/**
 * Leave the station (after the parent PIN, or closing a visit): stop the song and the wake lock.
 * The reader is left to the next screen: the redraw that follows hands it to the game's listener,
 * or stops it (syncReader).
 */
export function leaveStation() {
  clearInterval(S.tick);
  S.tick = 0;
  cancelAnimationFrame(S.anim);
  S.anim = 0;
  S.unwatch?.(); S.unwatch = null;
  stopMusic();
  S.wantWake = false;
  releaseWake();
  S.playing = new Map();
  S.party = null; S.msg = null;
  S.visit = null;
}

/** Whether the station is open as a visit (its ✕ goes back without the PIN). */
export function isVisit() {
  return ui.view === 'station' && Boolean(S.visit);
}

/** Close a visit: back to the screen the game was on (home when that can't be shown again). */
export function closeVisit() {
  const back = S.visit;
  leaveStation();
  const kid = back?.kidId ? kidById(back.kidId) : null;
  const view = backView(back, Boolean(kid));
  ui.view = view;
  if (view !== 'home') ui.kidId = kid.id;
  render();
  // the kid's village fills the screen and keeps its own place; the others get their scroll back
  if (view !== 'kid') window.scrollTo(0, view === back?.view ? back.scrollY || 0 : 0);
}

/** For tests: what the station is doing. */
export function stationState() {
  return {
    open: ui?.view === 'station',
    playing: [...S.playing].map(([kidId, p]) => ({ kidId, ...p })),
    phases: Object.fromEntries(S.phases),
    lead: songLead(S.playing, Date.now()),
    music: isMusicPlaying(),
    party: S.party && { ...S.party },
    msg: S.msg?.text || '',
    wake: Boolean(S.wake),
    reading: readerState().scanning,
    visit: S.visit?.view || '',   // the screen a visit goes back to ('' in the locked station or outside it)
    reader: readerFor(),          // who the reader is for: 'card' | 'station' | 'anywhere' | 'none'
    anywhere: S.anywhere,         // this device's switch
    sound: (ui?.view === 'station' && musicContext()?.state) || '', // the audio context: 'running', or 'suspended' until the page is touched
    soundHeld: soundHeld(),       // "Touch the screen for sound" is showing
  };
}

/**
 * One reading of a token: the only way taps reach the station (the phone's own reader now; a
 * WiFi reader could call this too).
 */
export function onTap(serial, now = Date.now()) {
  if (ui.view !== 'station') { tapOutside(serial, now); return; }
  const fresh = freshTap(S.reads, serial, now);
  if (!fresh) return;
  if (behind()) { say(null, 'Waiting for the family\'s latest copy…', now); render(); return; }
  newDay();
  const t = today();
  const found = findToken(state.kids, serial);
  const kid = found?.kid;
  const taskId = found?.link.task;
  const task = kid && taskById(kid, t, taskId);
  const r = decideTap({
    fresh,
    found,
    onToday: Boolean(kid) && todayIds(kid).includes(taskId),
    record: kid ? recordsOf(kid)[taskId] || null : null,
    playing: kid ? S.playing.get(kid.id) || null : null,
    task,
    now,
  });
  if (r.kind === 'unlinked') {
    for (const k of restingKids()) live(liveKey(k)).surprise();
    sounds.error();
    say(null, tapText('unlinked'), now);
  } else if (r.kind === 'wave' || r.kind === 'timer') {
    // a timer chore's token only waves here: the locked station never opens another screen
    live(liveKey(kid)).hop();
    sounds.tap();
    say(kid.id, r.kind === 'timer' ? tapText('timer', kid, null, taskId) : tapText(r.reason, kid, r.playing), now);
    // a second tap too soon: the kid may have done the chore before the first tap, so a button
    // lets them say so instead of waiting out the twenty seconds
    if (r.reason === 'soon') S.msg = { ...S.msg, finish: { kidId: kid.id, task: taskId }, until: now + SOON_MS };
  } else if (r.kind === 'start') {
    applyTaskChange(state, kid.id, t, taskId, r.save);
    save();
    S.playing.set(kid.id, { serial, task: taskId, startedAt: now, song: found.link.song || defaultSong(task) });
    S.phases.set(kid.id, 'playing');
    if (S.party?.kidId === kid.id) S.party = null;
    sounds.catch();
    S.msg = null;
    setTimeout(() => syncSong(Date.now()), 700);
  } else if (r.kind === 'finish') {
    finishChore(kid, t, taskId, r.save, now);
  }
  render();
}

/**
 * Check off a kid's chore in play: from its token's second tap, or from the "I finished" button
 * a second tap too soon brings up (the kid did the chore before tapping the token at all).
 */
function finishChore(kid, t, taskId, saveRec, now) {
  applyTaskChange(state, kid.id, t, taskId, saveRec);
  keepTodaysLists([kid]); // the day's list, for the history (app.js)
  save();
  const p = S.playing.get(kid.id);
  const flourish = Boolean(p) && songProgress(p, now).left > 0;
  S.playing.delete(kid.id);
  S.phases.delete(kid.id);
  S.party = { kidId: kid.id, task: taskId, at: now, until: now + PARTY_MS, flourish, pending: saveRec.status === 'pending', startedAt: p?.startedAt ?? now };
  S.msg = null;
  sounds.task();
  if (flourish) setTimeout(() => sounds.fanfare(), 350);
  confetti(flourish ? 140 : 90, 2400);
  syncSong(now);
}

function say(kidId, text, now) {
  S.msg = { kidId, text, until: now + MSG_MS };
}

/** What the station (or a toast elsewhere in the game) says about a tap that does nothing. taskId: the token's chore (for 'timer'). */
function tapText(reason, kid, playing, taskId) {
  return {
    unlinked: '🤔 That token isn\'t linked yet. A parent can link it in Settings.',
    behind: 'Waiting for the family\'s latest copy…',
    screen: 'Finish this first, then tap the token again.',
    parent: 'Close Parents first, then tap the token again.',
    done: `⭐ ${kid?.name}, that one's already done!`,
    'not-today': `${kid?.name}, that one isn't on today's list.`,
    soon: '👋 Keep going! Tap again when it\'s done.',
    busy: `👋 ${kid?.name}, finish ${playing ? taskName(kid, playing.task) : 'the other one'} first!`,
    timer: `👋 ${kid?.name}, ${taskId ? taskName(kid, taskId) : 'practice'} starts from your own screen.`,
  }[reason] || '';
}

// ---------- tokens on any screen ----------

/** A dialog (the PIN pad, a party, the menu) or a full-screen game, songbook sheet or chart is open over the screen. */
function overlayOpen() {
  return Boolean($modal && !$modal.hidden) || Boolean(document.querySelector('.playground, .little, .sheet-view:not([hidden]), .chart-view:not([hidden])'));
}

/**
 * A token read while the station isn't showing: jump into the station as a visit when the tap
 * starts or finishes a chore and the screen can be left, or open the kid's piano timer for a
 * timer chore; else a short toast, or nothing (stationrules.js tapScreen and outsideTap). The
 * switch off: nothing, as before it existed.
 */
function tapOutside(serial, now) {
  if (!S.anywhere || !state?.kids) return;
  const fresh = freshTap(S.reads, serial, now);
  const screen = tapScreen({ view: ui.view, overlay: overlayOpen() });
  const found = findToken(state.kids, serial);
  const kid = found?.kid;
  const taskId = found?.link.task;
  const t = today();
  const tap = decideTap({
    fresh,
    found,
    onToday: Boolean(kid) && todayIds(kid).includes(taskId),
    record: kid ? recordsOf(kid)[taskId] || null : null,
    playing: kid ? inPlayFrom([kid], recordsOf, todayIds).get(kid.id) || null : null,
    task: kid && taskById(kid, t, taskId),
    now,
  });
  const what = outsideTap({ fresh, screen, behind: behind(), tap });
  if (what.kind === 'ignore') return;
  if (what.kind === 'toast') { toast(tapText(what.reason, kid, tap.playing)); return; }
  if (what.kind === 'timer') { openTimer(kid, taskId); return; }
  openStation({ back: { view: ui.view, kidId: ui.kidId, scrollY: window.scrollY } });
  if (ui.view === 'station') onTap(serial, now); // the station takes the tap as its own (its reads start afresh)
}

/**
 * A timer chore's token: that kid's piano timer opens and starts, as the kid's own tap on the
 * chore and "Start practice" would (app.js onTaskTap and 'timer-start'). It carries on from the
 * seconds the chore already has. Listening starts too when the chore listens; without a touch
 * first the phone may not let the microphone start, and then startEars keeps its own error (the
 * timer page says so) while the timer runs on. Nothing here can throw past the tap.
 */
function openTimer(kid, taskId) {
  ui.kidId = kid.id;
  ui.taskId = taskId;
  ui.view = 'timer';
  render();
  window.scrollTo(0, 0);
  wakeEars();
  startTimer(true);
  startEars().catch(() => {});
}

/** Who the one reader is for now: the settings card, the station, the game's listener, or nobody. */
function readerFor() {
  if (S.cardOn) return 'card';
  if (ui?.view === 'station') return 'station';
  return anywhereWanted() ? 'anywhere' : 'none';
}

/** The game's listener is wanted: the switch is on, the device can read tokens, a token is linked, and not on the NFC test page. */
function anywhereWanted() {
  if (!S.anywhere || !readerSupported() || !state?.kids || ui?.view === 'nfc') return false;
  return state.kids.some((k) => Object.keys(k.tokens || {}).length);
}

/**
 * Give the reader to whoever should have it now (readerFor). The card and the station start
 * their own reading; for the game's listener this starts reading only when the NFC permission is
 * already 'granted' (it is looked up, never asked for) and the page is showing, and hands a scan
 * that is already running to onTap. A start that failed isn't tried again until the page shows
 * again (retry) or the switch is turned on.
 */
function syncReader({ retry = false } = {}) {
  S.anyWatch ||= onReaderChange(() => syncReader());
  const who = readerFor();
  if (who === 'card' || who === 'station') return;
  const r = readerState();
  if (who === 'none') {
    S.anyTried = false;
    if (r.scanning || r.starting) stopReader();
    return;
  }
  // never the USB device picker from here: only a parent's tap brings that up
  if (r.scanning) { S.anyTried = false; startReader(onTap, { ask: false }); return; } // the card's scan, handed back
  if (r.starting) { startReader(onTap, { ask: false }); return; }
  if (document.visibilityState !== 'visible') return;
  if (r.perm !== 'granted') {
    if (!S.permAsked) { S.permAsked = true; readerPermission(); }
    return;
  }
  if (S.anyTried && !retry) return;
  S.anyTried = true;
  startReader(onTap, { ask: false });
}

/** The card's switch: tokens on any screen of the game, on this device. */
function setAnywhere(on) {
  S.anywhere = Boolean(on);
  try { localStorage.setItem(ANYWHERE_KEY, S.anywhere ? '1' : '0'); } catch { /* lasts while the app is open */ }
  syncReader({ retry: true });
  render();
}

/** The page shows again: look up the permission again and start the game's or the station's scan afresh. */
function onShow() {
  const who = readerFor();
  if (who !== 'anywhere' && who !== 'station') return;
  readerPermission().then((perm) => {
    if (perm !== 'granted' || document.visibilityState !== 'visible' || readerFor() !== who) return;
    // a phone may have dropped the scan while the page was hidden without saying so (the USB
    // reader keeps reading, or comes back by itself: freshReader only hands it over)
    S.anyTried = true;
    freshReader(onTap);
  });
}

globalThis.document?.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ui) onShow();
});

// ---------- sound before the page was touched ----------

/** The station's sound is held back: sound is on, and the browser hasn't let the page play yet (no touch since it opened). */
function soundHeld() {
  if (ui?.view !== 'station' || !state?.settings?.sound) return false;
  const st = musicContext()?.state;
  return st === 'suspended';
}

function onSoundChange() {
  if (ui.view !== 'station') return;
  syncSong(Date.now());
  render();
}

// the first touch on the station lets sound play: the song starts, and the line goes
function onStationTouch() {
  if (ui?.view !== 'station') return;
  const ac = musicContext();
  if (ac?.state !== 'suspended') return;
  ac.resume().then(onSoundChange).catch(() => {});
}
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) globalThis.document?.addEventListener(type, onStationTouch, true);

/** A new day: chores in play from yesterday are dropped. */
function newDay() {
  if (S.day === today()) return false;
  S.day = today();
  S.playing = new Map();
  S.phases = new Map();
  S.party = null;
  syncSong(Date.now());
  return true;
}

/** The music: songLead's kid's (on past the song's time, until the cap); a soft chime over the song's last part. */
function syncSong(now) {
  if (ui.view !== 'station') return;
  const lead = songLead(S.playing, now);
  const kid = lead && kidById(lead);
  if (!kid || !state.settings.sound || document.visibilityState !== 'visible') { stopMusic(); return; }
  startMusic(kidTheme(kid));
  if (songProgress(S.playing.get(lead), now).ending && now - S.chimeAt >= CHIME_EVERY) {
    S.chimeAt = now;
    sounds.chime();
  }
}

function tick() {
  if (ui.view !== 'station') { clearInterval(S.tick); S.tick = 0; return; }
  const now = Date.now();
  let redraw = newDay();
  // a chore checked off elsewhere (a parent's tick on another phone) is no longer in play
  for (const [kidId, p] of S.playing) {
    const kid = kidById(kidId);
    if (!kid || recordsOf(kid)[p.task]?.status) { S.playing.delete(kidId); S.phases.delete(kidId); redraw = true; }
  }
  for (const [kidId, p] of S.playing) {
    const g = songProgress(p, now);
    const ring = document.querySelector(`[data-station-ring="${kidId}"]`);
    if (ring) { ring.style.setProperty('--p', g.part.toFixed(3)); ring.setAttribute('aria-label', ringLabel(g)); }
    const was = S.phases.get(kidId);
    if (g.phase === was) continue;
    S.phases.set(kidId, g.phase);
    // the end chime, once, when the song's time is up (not for a chore found already past it when the station opens)
    if (g.phase !== 'playing' && (was === 'playing' || (!was && g.phase === 'over'))) sounds.chime();
    redraw = true;
  }
  if (S.party && now >= S.party.until) { S.party = null; redraw = true; }
  if (S.msg && now >= S.msg.until) { S.msg = null; redraw = true; }
  // a visit goes back by itself once the party is over and nothing is in play
  if (S.visit && visitOver({ party: S.party, playing: S.playing.size, msg: S.msg })) { closeVisit(); return; }
  syncSong(now);
  if (redraw) render();
}

/** Kids shown resting: those with a token linked (all kids when nobody has one), not working or celebrating. */
function restingKids() {
  const withTokens = state.kids.filter((k) => Object.keys(k.tokens || {}).length);
  const kids = withTokens.length ? withTokens : state.kids;
  return kids.filter((k) => !S.playing.has(k.id) && S.party?.kidId !== k.id);
}

const REST = { valence: 0.45, arousal: 0.2, sleep: 0.25 };

// what the buddy in a chore scene is doing, for its label: [working, quiet, finished]
// (floor is both "Toys away" and "Clean up your room"; generic is any other chore)
const SCENE_SAYS = {
  bed: ['making the bed', 'humming by the bed', 'the bed is made'],
  teeth: ['brushing its teeth', 'humming by the sink', 'teeth sparkling'],
  'teeth-night': ['brushing its teeth', 'humming by the sink', 'teeth sparkling'],
  dressed: ['getting dressed', 'humming by the dresser', 'all dressed'],
  pajamas: ['putting on pajamas', 'humming by the dresser', 'pajamas on'],
  clothes: ['putting clothes in the basket', 'humming by the laundry basket', 'clothes all away'],
  floor: ['tidying up', 'humming by the toys', 'all tidy'],
  books: ['putting books away', 'humming by the books', 'books all away'],
  shower: ['washing in the shower', 'humming in the shower', 'clean and dry'],
  vacuum: ['vacuuming the floor', 'humming by the vacuum', 'all vacuumed'],
  dust: ['dusting the shelf', 'humming by the shelf', 'all dusted'],
  [GENERIC]: ['doing the chore', 'humming, waiting', 'all done'],
};
const sceneSays = (role, i) => (SCENE_SAYS[role] || SCENE_SAYS[GENERIC])[i];

/**
 * The chore scene for a kid's chore: its house role when that has a scene of its own
 * (stationscenes.js), else the general helper (GENERIC: no house link, or a role with no scene).
 */
function sceneRole(kid, taskId) {
  const role = houseRole(taskById(kid, today(), taskId));
  return role && sceneFor(role) ? role : GENERIC;
}

/** A chore scene's canvas (sceneLoop draws it; mode 'work' for a chore in play, 'finish' in the party card). */
const sceneHtml = (kid, taskId, role, mode, label) => `<canvas class="bs-scene" width="64" height="64" data-station-scene="${kid.id}" data-task="${esc(taskId)}" data-role="${esc(role)}" data-mode="${mode}" role="img" aria-label="${esc(label)}"></canvas>`;

/**
 * Draws every chore scene on the page at the time now, each only when its frame (12 a second)
 * changed since it was last drawn on that canvas. render() makes new canvases, so they are found
 * afresh each time.
 */
function drawScenes(now) {
  for (const c of document.querySelectorAll('canvas[data-station-scene]')) {
    const kid = kidById(c.dataset.stationScene);
    const taskId = c.dataset.task;
    let o;
    if (c.dataset.mode === 'finish') {
      if (!kid || S.party?.kidId !== kid.id) continue;
      const finishT = Math.max(0, now - S.party.at);
      o = { phase: 'finish', t: Math.max(0, now - S.party.startedAt), part: 1, finishT, phaseT: finishT, clock: finishT };
    } else {
      const p = kid && S.playing.get(kid.id);
      if (!p || p.task !== taskId) continue;
      const g = sceneTiming(p, now);
      o = { ...g, clock: g.t };
    }
    const key = `${o.phase} ${Math.floor(o.clock / SCENE_FRAME)}`;
    if (c.kqFrame === key) continue;
    c.kqFrame = key;
    drawScene(c.getContext('2d'), { kid, role: c.dataset.role, t: o.t, part: o.part, phase: o.phase, finishT: o.finishT, phaseT: o.phaseT, seed: sceneSeed(kid.id, taskId, S.day || today()) });
  }
}

/** The chore scenes' frame loop, from opening the station to leaving it; nothing is drawn while the page is hidden. */
function sceneLoop() {
  if (ui.view !== 'station') { S.anim = 0; return; }
  S.anim = requestAnimationFrame(sceneLoop);
  if (document.visibilityState === 'visible') drawScenes(Date.now());
}

const ringLabel = (g) => (g.phase === 'playing' ? `${Math.ceil(g.left)} seconds of song left` : 'The song\'s time is up');
const SUB = { over: '♪ Tap again when it\'s done', quiet: '♪ Humming… tap again when it\'s done' };

/** The station screen. */
export function viewStation() {
  const now = Date.now();
  const r = readerState();
  const party = S.party && kidById(S.party.kidId);
  const working = [...S.playing].map(([kidId, p]) => ({ kid: kidById(kidId), p })).filter((x) => x.kid).sort((a, b) => a.p.startedAt - b.p.startedAt);
  const lead = songLead(S.playing, now);
  const big = [];
  if (party) {
    const role = sceneRole(party, S.party.task);
    big.push(`<div class="bs-big bs-party" data-station-party="${party.id}" style="--kid:${party.color}">
        <div class="bs-orbit">
          <div class="bs-ring" aria-hidden="true" style="--p:1"><div class="bs-ring-inner"></div></div>
          ${sceneHtml(party, S.party.task, role, 'finish', `${party.name}'s buddy, ${sceneSays(role, 2)}!`)}
        </div>
        <b class="bs-name">${esc(party.name)}</b>
        <p class="bs-chore">🎉 ${esc(taskName(party, S.party.task))}${S.party.pending ? ' · a parent will check it' : ' · done!'}</p>
      </div>`);
  }
  for (const { kid, p } of working) {
    const g = songProgress(p, now);
    const quiet = g.phase === 'quiet';
    const role = sceneRole(kid, p.task);
    big.push(`<div class="bs-big bs-work ${quiet ? 'humming' : g.phase === 'over' ? 'over' : ''} ${lead === kid.id ? 'lead' : ''}" data-station-working="${kid.id}" style="--kid:${kid.color}">
        <div class="bs-orbit">
          <div class="bs-ring" role="img" aria-label="${ringLabel(g)}" data-station-ring="${kid.id}" style="--p:${g.part.toFixed(3)}"><div class="bs-ring-inner"></div></div>
          ${sceneHtml(kid, p.task, role, 'work', `${kid.name}'s buddy, ${sceneSays(role, quiet ? 1 : 0)}`)}
        </div>
        <b class="bs-name">${esc(kid.name)}</b>
        <p class="bs-chore">${esc(taskName(kid, p.task))}</p>
        <small class="bs-sub">${SUB[g.phase] || (lead === kid.id ? '♪' : '♪ (next song)')}</small>
      </div>`);
  }
  const resting = restingKids();
  const msgKid = S.msg?.kidId && kidById(S.msg.kidId);
  return `
    <div class="screen station ${big.length ? 'busy' : 'rest'}" data-station-view ${S.visit ? 'data-station-visit' : ''}>
      <button class="bs-exit" data-action="station-exit" aria-label="${S.visit ? 'Back to the game' : 'Leave the station'}">✕</button>
      ${soundHeld() ? '<p class="bs-sound" data-station-sound>🔈 Touch the screen for sound</p>' : ''}
      <div class="bs-stage">${big.join('')}</div>
      ${S.msg ? `<div class="bs-msg" data-station-msg ${msgKid ? `style="--kid:${msgKid.color}"` : ''}><p>${esc(S.msg.text)}</p>${S.msg.finish ? `<button class="btn huge bs-finish" data-action="station-finish" data-kid="${esc(S.msg.finish.kidId)}" data-task="${esc(S.msg.finish.task)}">✅ I finished</button>` : ''}</div>` : ''}
      ${!r.scanning ? `<div class="bs-reader">
          ${r.error ? `<p class="listen-error">${esc(r.error)}</p>` : ''}
          <button class="btn huge" data-action="station-allow" ${r.starting ? 'disabled' : ''}>${r.kind === 'usb' ? '🔌 Connect the token reader' : '📡 Start listening for tokens'}</button>
        </div>` : ''}
      <div class="bs-rest">${resting.map((k) => `
        <div class="bs-small" data-station-rest="${k.id}" style="--kid:${k.color}">
          ${liveHtml(liveKey(k), dressed(k), { feel: REST, label: `${k.name}'s buddy, resting` })}
          <small>${esc(k.name)}</small>
        </div>`).join('')}</div>
      ${!big.length && !S.msg ? '<p class="bs-hint">Tap a token to start a chore</p>' : ''}
    </div>`;
}

// ---------- keeping the screen awake ----------

async function takeWake() {
  if (!S.wantWake || S.wake || document.visibilityState !== 'visible' || !navigator.wakeLock?.request) return;
  try {
    const s = await navigator.wakeLock.request('screen');
    if (!S.wantWake) { s.release().catch(() => {}); return; }
    S.wake = s;
    s.addEventListener('release', () => { if (S.wake === s) S.wake = null; });
  } catch { /* the screen may sleep */ }
}

function releaseWake() {
  const s = S.wake;
  S.wake = null;
  s?.release().catch(() => {});
}

globalThis.document?.addEventListener('visibilitychange', () => {
  if (ui?.view !== 'station') return;
  // Chrome drops the wake lock when the page hides; take it again, and pick the song back up
  // (onShow looks up the NFC permission again and restarts the scan)
  if (document.visibilityState === 'visible') { takeWake(); syncSong(Date.now()); }
});
