// The buddy station's rules (js/station.js draws the screen): which printed chore token belongs to
// which kid's chore, and what one reading of a token means. Pure functions only: no screen, no
// saving, no clock (the time is always passed in), so every rule has a unit test
// (test/stationrules.test.js).
//
// A token is an NFC sticker inside a printed token. Its serial number links it to one kid's chore:
// kid.tokens[serial] = { task, song }, task the chore's id and song the work song's length in
// seconds. It is a map so that linking one token saves one field of the kid and never their
// chore list.
//
// Two taps of the same token: the first starts the chore and its work song and saves startedAt on
// that one chore's record for the day (no status, so every screen still shows it as not done).
// The second, at least MIN_MS later, checks it off as the kid's own "I did it" would, with
// by: 'token': waiting for a parent when the chore is one a parent checks, else done.
//
// A chore in play goes through three phases (songPhase): 'playing' while its song time lasts,
// 'over' once that time is up (a chime marks it; the music keeps going so the kid keeps working),
// and 'quiet' once it has been in play OVER_MS past its song time with no second tap (the music
// stops and the buddy hums, so a forgotten chore doesn't play music all morning). A second tap
// checks it off in any phase.
//
// A timer chore (minutes > 0: piano practice) can be linked too, with the same { task, song }
// (the song is never used). Its token is one tap, never two: tapped on a screen a token may jump
// from (tokens on any screen), it opens that kid's piano timer and starts it, and the timer checks
// the chore off by itself when its minutes are done, as always. It saves nothing of its own (no
// startedAt), so it is never a chore in play. The station itself only waves at it: piano practice
// starts from the kid's own screen.

/** A reading is a new tap only when that tag hasn't been read for this long (a token resting on the phone never counts). */
export const REPEAT_MS = 5000;
/** The second tap counts only this long after the first. */
export const MIN_MS = 20000;
/** How long the music keeps going after a chore's song time is up, with no second tap. */
export const OVER_MS = 10 * 60 * 1000;
/** Song lengths a parent can pick, in minutes. */
export const SONG_MINUTES = [1, 2, 3, 4, 5];

/** The starting song length for a chore, in seconds: 1 minute for the bed, 2 for teeth and anything else. */
export function defaultSong(task) {
  return /\bbed\b/i.test(task?.name || '') ? 60 : 120;
}

/** Chores a token can stand for: any chore, timer chores too (their token starts the timer). */
export function linkable(task) {
  return Boolean(task);
}

/** A timer chore (piano practice): its token starts the piano timer instead of a work song. */
export function isTimerChore(task) {
  return Number(task?.minutes) > 0;
}

/** Which kid and chore a token is linked to: { kid, link } or null. */
export function findToken(kids, serial) {
  for (const kid of kids || []) {
    const link = kid.tokens?.[serial];
    if (link?.task) return { kid, link };
  }
  return null;
}

/** The tokens linked to one kid's chore (usually one), as serial numbers. */
export function tokensFor(kid, taskId) {
  return Object.entries(kid?.tokens || {}).filter(([, l]) => l?.task === taskId).map(([s]) => s);
}

/**
 * Link a token to a kid's chore, moving it from wherever it was (another chore or another kid).
 * The song length stays when the token keeps its chore. Changes the kids in place; returns the
 * kids it changed.
 */
export function linkToken(kids, kidId, serial, taskId, song) {
  const changed = [];
  let keep = null;
  for (const kid of kids) {
    const old = kid.tokens?.[serial];
    if (!old) continue;
    if (kid.id === kidId && old.task === taskId) keep = old.song;
    delete kid.tokens[serial];
    changed.push(kid);
  }
  const kid = kids.find((k) => k.id === kidId);
  if (!kid) return changed;
  kid.tokens ||= {};
  kid.tokens[serial] = { task: taskId, song: song || keep || 120 };
  if (!changed.includes(kid)) changed.push(kid);
  return changed;
}

/** Forget a token. Returns the kid it was linked on, or null. */
export function unlinkToken(kids, serial) {
  const found = findToken(kids, serial);
  if (!found) return null;
  delete found.kid.tokens[serial];
  return found.kid;
}

/** Set the song length of every token on a kid's chore. Returns whether anything changed. */
export function setSong(kid, taskId, seconds) {
  let changed = false;
  for (const serial of tokensFor(kid, taskId)) {
    if (kid.tokens[serial].song !== seconds) { kid.tokens[serial].song = seconds; changed = true; }
  }
  return changed;
}

/**
 * The five-second rule. lastReads: Map of serial -> time of that tag's last reading (any reading,
 * counted or not). Returns whether this reading is a new tap, and remembers it.
 */
export function freshTap(lastReads, serial, now) {
  const last = lastReads.get(serial);
  lastReads.set(serial, now);
  return last == null || now - last >= REPEAT_MS;
}

/**
 * Chores already in play, rebuilt from today's records when the station opens: a linked chore on
 * today's list with startedAt and no status, never a timer chore. One per kid (the latest start).
 * kids: the kids; records(kid) -> today's tasks map; todays(kid) -> today's chore ids.
 * Returns a Map of kidId -> { serial, task, startedAt, song }.
 */
export function inPlayFrom(kids, records, todays) {
  const out = new Map();
  for (const kid of kids || []) {
    const recs = records(kid) || {};
    const ids = new Set(todays(kid));
    for (const [serial, link] of Object.entries(kid.tokens || {})) {
      const r = recs[link?.task];
      if (!ids.has(link?.task) || !r?.startedAt || r.status) continue;
      if (isTimerChore(kid.tasks?.find((t) => t.id === link.task))) continue;
      const was = out.get(kid.id);
      if (!was || r.startedAt > was.startedAt) out.set(kid.id, { serial, task: link.task, startedAt: r.startedAt, song: link.song || 120 });
    }
  }
  return out;
}

/**
 * What one reading of a token means. Everything it needs is passed in:
 * - fresh: whether it is a new tap (freshTap)
 * - found: findToken's answer for the serial (null when nobody linked it)
 * - onToday: whether the chore is on the kid's list today
 * - record: the chore's record for today ({ status, seconds, ... }), or null
 * - playing: the kid's chore in play ({ serial, task, startedAt, song }), or null
 * - task: the chore ({ verify, minutes })
 * - now: the time
 * Returns { kind, ... }:
 * - 'ignore': a repeat reading of a token still on the phone. Nothing happens.
 * - 'unlinked': nobody linked this token. A puzzled look.
 * - 'wave', reason 'not-today' | 'done' | 'soon' | 'busy': a small wave, nothing saved.
 *   busy carries the chore in play (playing), to show which token it is. A timer chore is done
 *   also once its seconds fill its minutes, and is never 'soon'.
 * - 'timer': a timer chore that can start (or carry on): open the kid's piano timer and start it.
 *   Nothing is saved here; the timer saves its seconds and checks the chore off itself.
 * - 'start': the first tap. Save `save` on the chore's record (startedAt), start the song.
 * - 'finish': the second tap. Save `save` on the chore's record (status, at, by: 'token').
 *   took: ms since the first tap.
 */
export function decideTap({ fresh, found, onToday, record, playing, task, now }) {
  if (!fresh) return { kind: 'ignore' };
  if (!found) return { kind: 'unlinked' };
  const taskId = found.link.task;
  if (!onToday) return { kind: 'wave', reason: 'not-today' };
  const st = record?.status;
  if (st === 'done' || st === 'pending') return { kind: 'wave', reason: 'done' };
  if (isTimerChore(task)) {
    if ((record?.seconds || 0) >= task.minutes * 60) return { kind: 'wave', reason: 'done' };
    if (playing && playing.task !== taskId) return { kind: 'wave', reason: 'busy', playing };
    return { kind: 'timer' };
  }
  if (playing && playing.task !== taskId) return { kind: 'wave', reason: 'busy', playing };
  if (playing) {
    if (now - playing.startedAt < MIN_MS) return { kind: 'wave', reason: 'soon' };
    return { kind: 'finish', took: now - playing.startedAt, save: finishRecord(task, now, playing.startedAt) };
  }
  return { kind: 'start', save: { startedAt: now } };
}

/**
 * The check-off a second tap saves: the same as the kid's own "I did it", by a token. took (ms
 * from the first tap) is kept on its own, so it outlasts a parent's approval (which sets at and by).
 */
export function finishRecord(task, now, startedAt) {
  const out = { status: task?.verify === 'parent' ? 'pending' : 'done', at: now, by: 'token' };
  if (startedAt && now >= startedAt) out.took = now - startedAt;
  return out;
}

/**
 * How far through its song a chore in play is: { left (seconds, 0 once the time is up), part (0
 * to 1, and 1 after), ending (in the last part), phase ('playing' | 'over' | 'quiet', songPhase) }.
 */
export function songProgress(playing, now) {
  const len = Math.max(1, playing.song || 120);
  const gone = Math.max(0, (now - playing.startedAt) / 1000);
  const left = Math.max(0, len - gone);
  return { left, part: Math.min(1, gone / len), ending: left > 0 && left <= endPart(len), phase: songPhase(playing, now) };
}

/**
 * A chore in play's phase: 'playing' while its song time lasts, 'over' once it is up (the music
 * still goes), 'quiet' from OVER_MS after that (the music stops, the buddy hums).
 */
export function songPhase(playing, now) {
  const len = Math.max(1, playing.song || 120) * 1000;
  const gone = now - playing.startedAt;
  if (gone < len) return 'playing';
  return gone < len + OVER_MS ? 'over' : 'quiet';
}

/** The last part of a song, which sounds different so the end can be heard coming: a quarter, 10 to 20 seconds. */
export function endPart(len) {
  return Math.max(10, Math.min(20, len / 4));
}

/**
 * Which kid's music plays (only one at a time): the chore in play started first among those whose
 * song time isn't up yet; when every one is past its time, the one started first among those not
 * yet quiet. Returns the kidId, or null when nothing is in play or everything is quiet.
 */
export function songLead(playing, now) {
  let lead = null;
  for (const [kidId, p] of playing) {
    const phase = songPhase(p, now);
    if (phase === 'quiet') continue;
    const rank = phase === 'playing' ? 0 : 1;
    if (!lead || rank < lead.rank || (rank === lead.rank && p.startedAt < lead.startedAt)) lead = { kidId, rank, startedAt: p.startedAt };
  }
  return lead?.kidId ?? null;
}

// The chore scenes (stationscenes.js) draw a chore in play in the buddy's room instead of the
// swaying buddy, for chores linked to a house role that has one. Their phase names differ.
const SCENE_PHASE = { playing: 'work', over: 'over', quiet: 'quiet' };

/**
 * What a chore in play's scene draws now: { phase ('work' | 'over' | 'quiet'), t (ms since the
 * first tap), part (songProgress's), phaseT (ms since that phase began: the first tap, the song's
 * time running out, or the music stopping) }.
 */
export function sceneTiming(playing, now) {
  const len = Math.max(1, playing.song || 120) * 1000;
  const t = Math.max(0, now - playing.startedAt);
  const g = songProgress(playing, now);
  const began = { playing: 0, over: len, quiet: len + OVER_MS }[g.phase];
  return { phase: SCENE_PHASE[g.phase], t, part: g.part, phaseT: Math.max(0, t - began) };
}

/**
 * Which silly beats a scene shows in which order: a whole number from 1 to 9973, the same for one
 * kid's chore all day (a redraw, or the station opened again, looks the same) and different the
 * next day.
 */
export function sceneSeed(kidId, taskId, day) {
  let h = 0x811c9dc5;
  for (const ch of `${kidId}|${taskId}|${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return ((h >>> 0) % 9973) + 1;
}

/** "3 min", "45 s", "1 h 5 min": how long a chore took. */
export function tookText(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

/** What the parents' Today view says about a chore's token run, from its record, or ''. */
export function tokenNote(record) {
  if (!record || (record.status !== 'done' && record.status !== 'pending')) return '';
  const viaToken = record.by === 'token' || record.took != null;
  if (!viaToken) return '';
  const took = record.took != null ? ` · took ${tookText(record.took)}` : '';
  return `Done with a token${took}${record.by === 'parent' ? ' · approved' : ''}`;
}

// ---------- a token tapped outside the station (tokens on any screen) ----------
//
// With "Tokens work on any screen" on (this device's switch on the Buddy station card), a token
// tapped anywhere in the game is heard. A tap that starts or finishes a chore opens the station
// as a visit: the parent PIN isn't needed to close it, and it goes back to the screen the game
// was on. A timer chore's token that can start opens that kid's piano timer instead, running.
// Anything else is a short note (a toast), or nothing at all on screens where the microphone or a
// practice timer runs.

/** Screens a token may jump away from: nothing is lost there, and the game can come back to them as they were. */
export const TAP_JUMP = ['home', 'kid', 'wardrobe'];
/**
 * Screens that ignore tokens without a word: the piano timer, the listening screen and the piano
 * watch (the microphone or a practice timer is running), and the NFC test page (its own reader).
 */
export const TAP_QUIET = ['timer', 'listen', 'watch', 'nfc'];

/** Parents' own screens beside Parents itself: the Chore tokens screen (where tokens are linked). */
export const TAP_PARENT = ['parent', 'tokens'];

/**
 * What a screen does with a token: 'station' (the station takes it as always), 'quiet' (ignored
 * silently), 'parent' (Parents or its Chore tokens screen is open: a note to close it first), 'screen' (something is in
 * progress that a jump would lose: a game, a recording, a song being made, an open dialog such
 * as the PIN pad, setup; a note to finish it first) or 'jump'. Any screen not known here counts
 * as 'screen'. overlay: a dialog or a full-screen game is open over the screen.
 */
export function tapScreen({ view, overlay = false }) {
  if (view === 'station') return 'station';
  if (TAP_QUIET.includes(view)) return 'quiet';
  if (TAP_PARENT.includes(view)) return 'parent';
  if (overlay || !TAP_JUMP.includes(view)) return 'screen';
  return 'jump';
}

/**
 * What a token tapped outside the station does. fresh: freshTap's answer; screen: tapScreen's;
 * behind: this device is still waiting for the family's latest copy; tap: decideTap's answer for
 * the token (with the kid's chore in play rebuilt from today's records). Returns:
 * - { kind: 'ignore' }: nothing at all (a token resting on the phone, a quiet screen).
 * - { kind: 'toast', reason }: a short note and no jump. reason is 'screen' | 'parent' | 'behind'
 *   | 'unlinked', or decideTap's wave reason ('done' | 'not-today' | 'soon' | 'busy').
 * - { kind: 'jump' }: open the station as a visit and let it take the tap (a start or a finish).
 * - { kind: 'timer' }: open the kid's piano timer for the chore and start it (no station).
 */
export function outsideTap({ fresh, screen, behind, tap }) {
  if (!fresh || screen === 'quiet' || screen === 'station') return { kind: 'ignore' };
  if (screen !== 'jump') return { kind: 'toast', reason: screen };
  if (behind) return { kind: 'toast', reason: 'behind' };
  if (tap.kind === 'start' || tap.kind === 'finish') return { kind: 'jump' };
  if (tap.kind === 'timer') return { kind: 'timer' };
  if (tap.kind === 'unlinked') return { kind: 'toast', reason: 'unlinked' };
  if (tap.kind === 'wave') return { kind: 'toast', reason: tap.reason };
  return { kind: 'ignore' };
}

/**
 * Whether a visit to the station is over and the game goes back by itself: no party card, no
 * chore in play (any kid's) and no note still showing. playing: the number of chores in play.
 */
export function visitOver({ party, playing, msg }) {
  return !party && !playing && !msg;
}

/**
 * The screen a visit goes back to: the one the game was on (back: { view, kidId }), or home when
 * that can't be shown again (a kid's screen whose kid is gone, or a screen a token never jumps
 * from). kidThere: whether back.kidId is still one of the kids.
 */
export function backView(back, kidThere) {
  if (!back || !TAP_JUMP.includes(back.view)) return 'home';
  if (back.view !== 'home' && !kidThere) return 'home';
  return back.view;
}

// ---------- the USB token reader's lines (usbreader.js) ----------
//
// The station's Raspberry Pi has no NFC: a Raspberry Pi Pico with an RFID reader, on USB, prints
// a line for each thing it sees:
//   TOKEN 04:4f:23:9b:e4:2a:81        once, when a token arrives (its serial, as Web NFC writes it)
//     still here: 9 of 9 reads        about once a second while it rests there
//   GONE                              when it leaves
// and other lines (a greeting, the chip's version) that mean nothing here. Text comes in chunks
// that may end in the middle of a line, and a line may end in CR LF.

/** A token's serial number: 4 to 10 bytes in hex, joined by colons. */
const SERIAL_RE = /^[0-9a-f]{2}(?::[0-9a-f]{2}){3,9}$/i;
/** A line held back this long without its end is dropped (not from the reader, or garbled). */
const LINE_MAX = 512;

/** A new reader's line state: { buf (the start of a line not ended yet), resting (the token on the reader, or '') }. */
export function tokenTextState() {
  return { buf: '', resting: '' };
}

/**
 * One whole line from the reader: { read, resting }. read: the serial this line is a reading of
 * ('' for none): a TOKEN line's own serial (lower case; also now the resting token), or the
 * resting token again for a "still here" line (so a token left on the reader reads on, as a tag
 * resting on a phone does, and the five-second rule keeps it from counting twice). GONE forgets
 * the resting token. A TOKEN line with a serial that isn't one, and any other line, change nothing.
 */
export function tokenLine(line, resting = '') {
  const text = String(line || '').trim();
  const tok = /^TOKEN\s+(\S+)$/.exec(text);
  if (tok) {
    if (!SERIAL_RE.test(tok[1])) return { read: '', resting };
    const serial = tok[1].toLowerCase();
    return { read: serial, resting: serial };
  }
  if (/^still here\b/i.test(text)) return { read: resting, resting };
  if (text === 'GONE') return { read: '', resting: '' };
  return { read: '', resting };
}

/**
 * Feed a chunk of the reader's text (st: tokenTextState(), changed in place). Returns the serials
 * read by the lines it ended, in order (each one reading: listener(serial, at)).
 */
export function readTokenText(st, text) {
  const parts = (st.buf + String(text || '')).split('\n');
  st.buf = parts.pop();
  if (st.buf.length > LINE_MAX) st.buf = '';
  const reads = [];
  for (const line of parts) {
    const r = tokenLine(line, st.resting);
    st.resting = r.resting;
    if (r.read) reads.push(r.read);
  }
  return reads;
}
