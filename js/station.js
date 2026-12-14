// The buddy station: a parent's Android phone, brought into the kids' room at chore time and
// taken out again (Taylor's rule: no internet-connected phone is left on and unlocked in the
// kids' room). Kids tap printed chore tokens (NFC stickers) on it.
//
// - Parents › Settings › Buddy station (stationCard): link each token to one kid's chore, set
//   each chore's song length, check what a token is linked to, switch "Tokens work on any screen
//   of the game" on or off for this device, and start the station. A timer chore (piano
//   practice) links like any other, with no song length: its token starts the piano timer.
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
//   only, under ANYWHERE_KEY), once a token is linked, Web NFC is there and its permission is
//   already 'granted', the game reads tokens on every screen without asking for anything (the
//   permission prompt only ever comes from a parent's tap: Link, Check a token, or the station's
//   Start listening). A fresh tap (the five-second rule) of a token whose chore can start, or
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
// One reader (nfc.js), one way in. The card reads while a parent links or checks a token; the
// station reads while it is open; otherwise the game's listener reads (syncReader decides after
// each redraw and whenever the reader or the permission changes). On the NFC test page the
// game's listener stops, as that page keeps its own reader; it starts again after.
// Every tap comes in through onTap(serial), so a WiFi reader can feed the same screen later.
// The rules live in stationrules.js. One tap saves only that chore's record for the day.
// Station mode and the chores in play are kept in this module only: nothing about the station
// goes to the family, and closing the app ends it (in-play chores come back from the records).

import { state, ui, save, render, today, esc, kidById, taskById, liveKey, dressed, toast, cloud, cloudCfg, kidTheme, $modal } from './ctx.js';
import { applyTaskChange, entryFor, tasksForDay } from './logic.js';
import { sounds, confetti } from './fx.js';
import { liveHtml, live } from './live.js';
import { houseRole } from './houserules.js';
import { sceneFor, drawScene, GENERIC } from './stationscenes.js';
import { startMusic, stopMusic, musicContext, isMusicPlaying, muffleMusic } from './music.js';
import { stopRecord } from './turntable.js';
import { nfcSupported, nfcState, nfcPermission, startNfc, startNfcIfAllowed, stopNfc, onNfcChange } from './nfc.js';
import { startTimer, startEars, wakeEars } from './timer-ui.js';
import {
  SONG_MINUTES, defaultSong, linkable, isTimerChore, findToken, tokensFor, linkToken, unlinkToken, setSong,
  freshTap, inPlayFrom, decideTap, songProgress, songLead, sceneTiming, sceneSeed,
  tapScreen, outsideTap, visitOver, backView,
} from './stationrules.js';

const PARTY_MS = 5000;
const MSG_MS = 4000;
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
  // the settings card
  cardOn: false,      // the card is reading (Link, or Check a token)
  linkWant: null,     // { kidId, taskId } while waiting for a token to link
  cardReads: new Map(),
  last: null,         // { serial, text } what the latest token on the card is
  unwatch: null,
};

const todayIds = (kid) => tasksForDay(state, kid, today(), today()).map((t) => t.id);
const recordsOf = (kid) => entryFor(state, kid.id, today())?.tasks || {};
const behind = () => Boolean(cloudCfg) && !cloud?.gotState;
const taskName = (kid, taskId) => {
  const t = taskById(kid, today(), taskId);
  return t ? `${t.icon || ''} ${t.name}`.trim() : 'a chore that\'s gone';
};

// ---------- Parents › Settings › Buddy station ----------

/** The Buddy station card in Parents › Settings. */
export function stationCard() {
  if (!nfcSupported()) {
    return `
    <div class="card station-card" data-station-card="unsupported">
      <h2>🧸 Buddy station</h2>
      <p class="muted small">This device can't read chore tokens. The buddy station works in Chrome on an Android phone with NFC.</p>
    </div>`;
  }
  if (behind()) {
    return `
    <div class="card station-card" data-station-card="waiting">
      <h2>🧸 Buddy station</h2>
      <p class="muted small">Opens once this phone has the family's latest copy.</p>
    </div>`;
  }
  const r = nfcState();
  const reading = S.cardOn && r.scanning;
  const want = S.linkWant && kidById(S.linkWant.kidId);
  const kids = state.kids.map((kid) => {
    const rows = kid.tasks.filter(linkable).map((task) => {
      const serials = tokensFor(kid, task.id);
      const song = serials.length ? kid.tokens[serials[0]].song : 0;
      const waiting = S.linkWant?.kidId === kid.id && S.linkWant?.taskId === task.id;
      const data = `data-kid="${kid.id}" data-task="${task.id}"`;
      return `<div class="bs-link ${serials.length ? 'linked' : ''}" ${data}>
          <span class="ic" aria-hidden="true">${esc(task.icon || '•')}</span>
          <span class="tx"><b>${esc(task.name)}</b><small>${serials.length ? `🔗 ${serials.length === 1 ? 'Token linked' : `${serials.length} tokens linked`}` : 'No token'}</small></span>
          ${serials.length && isTimerChore(task) ? '<span class="bs-song" data-station-timer>⏱ Starts the timer</span>' : ''}
          ${serials.length && !isTimerChore(task) ? `<label class="bs-song">Song <select data-station-song ${data} aria-label="Song length for ${esc(task.name)}">${SONG_MINUTES.map((m) => `<option value="${m * 60}" ${song === m * 60 ? 'selected' : ''}>${m} min</option>`).join('')}${SONG_MINUTES.includes(song / 60) ? '' : `<option value="${song}" selected>${Math.round(song / 6) / 10} min</option>`}</select></label>` : ''}
          ${waiting
    ? `<button class="btn ghost mini" data-action="station-link-cancel">Cancel</button>`
    : `<button class="btn ${serials.length ? 'ghost' : ''} mini" data-action="station-link" ${data}>${serials.length ? 'Link another' : 'Link'}</button>`}
          ${serials.length ? `<button class="linkish" data-action="station-unlink" ${data} aria-label="Unlink the token for ${esc(task.name)}">✕</button>` : ''}
        </div>`;
    }).join('');
    return `<div class="bs-kid-links"><h3>${esc(kid.name)}</h3>${rows || '<p class="muted small">No chores a token can stand for.</p>'}</div>`;
  }).join('');
  const linked = state.kids.some((k) => Object.keys(k.tokens || {}).length);
  return `
    <div class="card station-card" data-station-card="ready">
      <h2>🧸 Buddy station</h2>
      <p class="muted small">Bring this phone into the room at chore time. A kid taps a chore token once to start it with a song, and again when it's done. A piano timer's token starts the timer instead, from any screen of the game (not the station). Pin the app (Android's app pinning) before handing the phone over; leaving the station takes the parent PIN.</p>
      ${want
    ? `<p class="bs-hold" data-station-hold><b>Hold the token for ${esc(want.name)}'s ${esc(taskName(want, S.linkWant.taskId))} to the back of the phone…</b></p>`
    : reading ? '<p class="muted small" data-station-reading>📡 Tap any token to see what it\'s linked to.</p>' : ''}
      ${S.last ? `<p class="bs-last" data-station-last>${esc(S.last.text)}</p>` : ''}
      ${r.error ? `<p class="listen-error">${esc(r.error)}</p>` : ''}
      ${!reading && !want ? '<button class="btn ghost" data-action="station-read">📡 Check a token</button>' : ''}
      ${kids || '<p class="muted small">Add kids first.</p>'}
      <label class="row bs-anywhere"><input type="checkbox" data-station-anywhere ${S.anywhere ? 'checked' : ''}> Tokens work on any screen of the game</label>
      <p class="muted small bs-anywhere-note" data-station-anywhere-note>${anywhereNote(r, linked)}</p>
      <button class="btn huge" data-action="station-start" ${linked ? '' : 'disabled'}>▶ Start the station</button>
      ${linked ? '' : '<p class="muted small">Link a token first.</p>'}
    </div>`;
}

/** Under the switch: what it does, and what it still waits for on this device. */
function anywhereNote(r, linked) {
  if (!S.anywhere) return 'Off: tokens are read only on the station and here.';
  if (r.perm === 'denied') return 'NFC is blocked for this app. Allow it in Chrome\'s site settings (the lock or ⓘ next to the address).';
  if (r.perm !== 'granted') return 'Tap Check a token once to allow NFC; then a kid can tap a token on any screen to start a chore.';
  if (!linked) return 'Link a token first.';
  return 'On this phone only. The piano timer and listening screens ignore tokens.';
}

/**
 * After each redraw: keep the card up to date while it's on screen; when it's gone, the card's
 * reading ends and the game's own listener takes the reader back (syncReader).
 */
export function mountStationCard(root) {
  const card = root.querySelector('[data-station-card="ready"]');
  if (ui.view === 'station') { drawScenes(Date.now()); return; } // the station's fresh scene canvases, before they show blank
  if (!card) {
    if (S.unwatch || S.linkWant || S.cardOn) { S.cardOn = false; S.linkWant = null; S.last = null; S.unwatch?.(); S.unwatch = null; }
    syncReader();
    return;
  }
  if (!card.dataset.live) {
    card.dataset.live = '1';
    card.addEventListener('change', onCardChange);
  }
  // the card reads from the parent's tap (Link, or Check a token), never just by opening Settings
  if (!S.unwatch) S.unwatch = onNfcChange(() => render());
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

export const stationActions = {
  'station-link': async (el) => {
    S.linkWant = { kidId: el.dataset.kid, taskId: el.dataset.task };
    S.last = null;
    S.cardOn = true;
    render();
    // from the parent's tap, so Chrome may ask for NFC here
    if (!(await startNfc(onCardRead))) { S.linkWant = null; S.cardOn = false; render(); }
  },
  'station-link-cancel': () => { S.linkWant = null; render(); },
  'station-read': async () => {
    S.cardOn = true;
    // from the parent's tap, so Chrome may ask for NFC here; a scan the game already runs is handed over
    const ok = await startNfc(onCardRead);
    if (!ok) S.cardOn = false;
    render();
  },
  'station-unlink': (el) => {
    const kid = kidById(el.dataset.kid);
    if (!kid) return;
    for (const serial of tokensFor(kid, el.dataset.task)) unlinkToken(state.kids, serial);
    save();
    S.last = { serial: '', text: `Unlinked ${kid.name}'s ${taskName(kid, el.dataset.task)}.` };
    render();
  },
  'station-start': () => openStation(),
  'station-allow': () => { startNfc(onTap); },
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
  S.unwatch = onNfcChange(() => { if (ui.view === 'station') render(); });
  startNfcIfAllowed(onTap);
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
    reading: nfcState().scanning,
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
    applyTaskChange(state, kid.id, t, taskId, r.save);
    save();
    const p = S.playing.get(kid.id);
    const flourish = Boolean(p) && songProgress(p, now).left > 0;
    S.playing.delete(kid.id);
    S.phases.delete(kid.id);
    S.party = { kidId: kid.id, task: taskId, at: now, until: now + PARTY_MS, flourish, pending: r.save.status === 'pending', startedAt: p?.startedAt ?? now };
    S.msg = null;
    sounds.task();
    if (flourish) setTimeout(() => sounds.fanfare(), 350);
    confetti(flourish ? 140 : 90, 2400);
    syncSong(now);
  }
  render();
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

/** The game's listener is wanted: the switch is on, the phone can read NFC, a token is linked, and not on the NFC test page. */
function anywhereWanted() {
  if (!S.anywhere || !nfcSupported() || !state?.kids || ui?.view === 'nfc') return false;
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
  S.anyWatch ||= onNfcChange(() => syncReader());
  const who = readerFor();
  if (who === 'card' || who === 'station') return;
  const r = nfcState();
  if (who === 'none') {
    S.anyTried = false;
    if (r.scanning || r.starting) stopNfc();
    return;
  }
  if (r.scanning) { S.anyTried = false; startNfc(onTap); return; } // the card's scan, handed back
  if (r.starting) { startNfc(onTap); return; }
  if (document.visibilityState !== 'visible') return;
  if (r.perm !== 'granted') {
    if (!S.permAsked) { S.permAsked = true; nfcPermission(); }
    return;
  }
  if (S.anyTried && !retry) return;
  S.anyTried = true;
  startNfc(onTap);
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
  nfcPermission().then((perm) => {
    if (perm !== 'granted' || document.visibilityState !== 'visible' || readerFor() !== who) return;
    // a phone may have dropped the scan while the page was hidden without saying so
    S.anyTried = true;
    stopNfc();
    startNfc(onTap);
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
  const r = nfcState();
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
      ${S.msg ? `<p class="bs-msg" data-station-msg ${msgKid ? `style="--kid:${msgKid.color}"` : ''}>${esc(S.msg.text)}</p>` : ''}
      ${!r.scanning ? `<div class="bs-reader">
          ${r.error ? `<p class="listen-error">${esc(r.error)}</p>` : ''}
          <button class="btn huge" data-action="station-allow" ${r.starting ? 'disabled' : ''}>📡 Start listening for tokens</button>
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
