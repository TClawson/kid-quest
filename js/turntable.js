// The turntable in the buddy's house (a 300-coin piece of furniture, sold once the music house
// is open): it plays the kid's own music, the songs they wrote at the composing desk, the mixes
// kept in the recording studio and the tunes kept from the Note-o-Matic. A record can play
// once, or go on repeat as the house's music. The kid can also make a playlist: some records
// in their own order (the same one twice is fine), played through once or on repeat as the
// house's music. On repeat, a record or the playlist plays whenever the buddy is in the house,
// instead of the village song (which inside the house is only heard faintly, from outside:
// music.js muffleMusic). Each time round it fades out, rests a moment and starts again, so the
// loop never jumps; in a playlist each record rests a moment before the next. Its loudness is
// the kid's to set.
//
// Like the studio's mixes and tunes (studio-store.js), what's on repeat, the playlist and how
// loud are kept on this tablet only, per kid (each kid has their own tablet user).
//
// app.js calls houseRecord() whenever it decides what music plays (syncMusic), and
// openTurntable() when the buddy walks up to it.

import { state, esc, kidById, toast, openModal, $modal } from './ctx.js';
import { musicContext, stopMusic } from './music.js';
import { loadMixes, loadTunes, loadTake, loadSongs } from './studio-store.js';
import { renderMix, renderTune, renderSong } from './mixsound.js';
import { hasTurntable } from './furniture.js';
import { mixSeconds, MIX_SLOTS } from './studiorules.js';
import { tuneName, tuneAbout, TUNE_SLOTS } from './tunerules.js';
import { SONG_SLOTS, keyName, loopSeconds } from './composerules.js';

// ---------- the rules (no sound, no screen) ----------

/** A record on repeat: it fades out over its last `fadeOut` seconds, then `gap` seconds of quiet. */
export const LOOP = { fadeIn: 0.03, fadeOut: 0.5, gap: 1.5 };
export const VOL_TOP = 10;
export const VOL_START = 7;

/** The turntable's loudness knob (0 to VOL_TOP) as a gain: quieter steps near the bottom, as ears hear it. */
export const volGain = (v) => (Math.max(0, Math.min(VOL_TOP, v)) / VOL_TOP) ** 2;

/**
 * One time round of a record: its sound with a soft start, a fade over its last moments, and
 * (on repeat) a rest after it, so the next time round starts cleanly. samples: one channel.
 */
export function shapePass(samples, rate, { loop = false, fadeIn = LOOP.fadeIn, fadeOut = LOOP.fadeOut, gap = LOOP.gap } = {}) {
  const n = samples.length;
  const out = new Float32Array(n + (loop ? Math.round(gap * rate) : 0));
  out.set(samples);
  const fi = Math.min(Math.round(fadeIn * rate), Math.floor(n / 4));
  for (let i = 0; i < fi; i += 1) out[i] *= i / fi;
  const fo = Math.min(Math.round(fadeOut * rate), Math.floor(n / 3));
  for (let i = 0; i < fo; i += 1) out[n - 1 - i] *= i / fo;
  return out;
}

const SLOTS = { mix: MIX_SLOTS, tune: TUNE_SLOTS, song: SONG_SLOTS };

/**
 * A record's key: 'song:0' to 'song:5' (the composing desk's song shelf), 'mix:0' to 'mix:2'
 * (the studio's kept mixes), 'desk' (the mix on the studio desk), 'tune:0' to 'tune:5'.
 */
export function validRecord(key) {
  if (key === 'desk') return true;
  const m = /^(mix|tune|song):(\d)$/.exec(String(key || ''));
  return Boolean(m) && Number(m[2]) < SLOTS[m[1]];
}

/** What the house music can be: a record (its key) or the playlist. */
export const LIST = 'list';
export const validLoop = (key) => key === LIST || validRecord(key);

const hasClips = (mix) => Boolean(mix?.tracks?.some((t) => t.length));

/**
 * What a kid can put on: [{ key, name, about, group: 'song' | 'mix' | 'tune', data }] from the
 * songs on their composing desk's shelf (the ones with notes), their kept mixes, the mix on the
 * studio desk, and their kept tunes. mixes: studio-store.js loadMixes, tunes: loadTunes,
 * songs: the shelf from loadSongs.
 */
export function recordList(mixes, tunes, songs = []) {
  const out = [];
  const secs = (s) => `${Math.max(1, Math.round(s))} second${Math.round(s) === 1 ? '' : 's'}`;
  (songs || []).forEach((s, i) => {
    if (s?.tune?.some(Number.isInteger)) out.push({ key: `song:${i}`, name: s.name || `Song ${i + 1}`, about: `My song, ${keyName(s.key)}, ${secs(loopSeconds(s.meter, s.bpm))}`, group: 'song', data: s });
  });
  (mixes?.slots || []).forEach((m, i) => {
    if (hasClips(m)) out.push({ key: `mix:${i}`, name: m.name || `Mix ${i + 1}`, about: `Studio mix, ${secs(mixSeconds(m))}`, group: 'mix', data: m });
  });
  if (hasClips(mixes?.draft)) out.push({ key: 'desk', name: 'On the studio desk', about: `Not kept yet, ${secs(mixSeconds(mixes.draft))}`, group: 'mix', data: mixes.draft });
  (tunes || []).forEach((t, i) => { if (t) out.push({ key: `tune:${i}`, name: tuneName(i), about: tuneAbout(t), group: 'tune', data: t }); });
  return out;
}

// ---------- what's kept on this tablet ----------

const KEY = 'kidquest.turntable';
function readAll(storage = globalThis.localStorage) {
  try { return JSON.parse(storage?.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

/** The most records a playlist holds. */
export const LIST_MOST = 12;

/**
 * A kid's turntable: { loop: the house music (a record's key, LIST for the playlist, or null),
 * vol: 0 to VOL_TOP, list: the playlist, record keys in order }.
 */
export function deckOf(kidId, storage = globalThis.localStorage) {
  const d = readAll(storage)[kidId] || {};
  const list = Array.isArray(d.list) ? d.list.filter(validRecord).slice(0, LIST_MOST) : [];
  return {
    loop: validLoop(d.loop) && (d.loop !== LIST || list.length) ? d.loop : null,
    vol: Number.isInteger(d.vol) && d.vol >= 0 && d.vol <= VOL_TOP ? d.vol : VOL_START,
    list,
  };
}

// ---------- the playlist (pure: a new list each time) ----------

/** The playlist with a record added at the end (unchanged when it is full). */
export const addToList = (list, key) => (validRecord(key) && list.length < LIST_MOST ? [...list, key] : list.slice());

/** The playlist with its record at `i` moved one place up (dir -1) or down (dir 1). */
export function moveInList(list, i, dir) {
  const out = list.slice();
  const j = i + dir;
  if (i < 0 || i >= out.length || j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** The playlist without its record at `i`. */
export const dropFromList = (list, i) => list.filter((_, j) => j !== i);

/** The playlist with records that are gone (an emptied slot) taken off. */
export const keepFound = (list, records) => list.filter((k) => records.some((r) => r.key === k));

/** Change a kid's turntable (some of { loop, vol, list }). */
export function setDeck(kidId, change, storage = globalThis.localStorage) {
  const all = readAll(storage);
  all[kidId] = { ...deckOf(kidId, storage), ...change };
  try { storage?.setItem(KEY, JSON.stringify(all)); } catch { /* private window: it just isn't remembered */ }
}

// ---------- playing ----------

const T = {
  kid: '', key: '', // what's on: the kid and the record
  mode: '', // 'once', 'loop' (one record on repeat), 'list' (the playlist once through) or 'listloop' (on repeat)
  list: [], at: -1, // a playlist being played: its records, and which one is on
  loading: false, // its sound is being made
  src: null, gain: null,
  token: 0,
  failed: new Set(), // `${kid}|${key}` (or `${kid}|list`) that couldn't be played: not tried again by itself
};
const made = new Map(); // `${kid}|${key}|${sig}` -> Promise<AudioBuffer|null>, the last few
const KEEP_MADE = 3;
const watchers = new Set();
let sync = null; // app.js: decide the music again (a record ended or stopped)

const inList = (mode) => mode === 'list' || mode === 'listloop';

/** app.js: what to call when the turntable stops or starts by itself, so the music is decided again. */
export function setTurntableSync(fn) { sync = fn; }

function changed() {
  for (const fn of watchers) fn();
  queueMicrotask(() => sync?.());
}

/** A short stand-in for a record's contents, so a changed mix or tune is made again. */
function sigOf(data) {
  const s = JSON.stringify(data);
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${s.length}.${h.toString(36)}`;
}

/** Everything a kid can put on, read from the tablet. */
async function loadRecords(kidId) {
  const [mixes, tunes, songs] = await Promise.all([
    loadMixes(kidId).catch(() => null),
    loadTunes(kidId).catch(() => []),
    loadSongs(kidId).then((s) => s.shelf).catch(() => []),
  ]);
  return recordList(mixes, tunes, songs);
}

function renderRecord(rec, rate) {
  if (rec.group === 'tune') return renderTune(rec.data, { rate });
  if (rec.group === 'song') return renderSong(rec.data, { rate });
  return renderMix(rec.data, { rate, loadTake });
}

/** A record's sound, made once (null when it is gone or can't be made). */
async function recordSound(kidId, key, rate) {
  const rec = (await loadRecords(kidId)).find((r) => r.key === key);
  if (!rec) return null;
  const id = `${kidId}|${key}|${sigOf(rec.data)}|${rate}`;
  if (!made.has(id)) {
    made.set(id, renderRecord(rec, rate).catch(() => null));
    while (made.size > KEEP_MADE) made.delete(made.keys().next().value);
  }
  const buf = await made.get(id);
  if (!buf) made.delete(id);
  return buf;
}

function stopSource() {
  const { src, gain } = T;
  T.src = null; T.gain = null;
  if (!src) return;
  src.onended = null;
  const ac = gain.context;
  const t = ac.currentTime;
  try {
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.25);
    src.stop(t + 0.3);
  } catch { /* already stopped */ }
  setTimeout(() => { try { src.disconnect(); gain.disconnect(); } catch { /* gone */ } }, 500);
}

function clear() {
  stopSource();
  Object.assign(T, { kid: '', key: '', mode: '', list: [], at: -1, loading: false });
}

/**
 * Put one record on the turntable (the needle is already lifted). In a playlist, each record
 * rests a moment after it (but the last, played once through) and the next follows by itself.
 * misses: records in a row in this playlist that couldn't be played.
 */
async function startTrack(kidId, key, mode, token, misses = 0) {
  const ac = musicContext();
  if (!ac) return;
  stopSource();
  Object.assign(T, { kid: kidId, key, mode, loading: true });
  T.failed.delete(`${kidId}|${key}`);
  stopMusic(); // the village song makes way
  changed();
  try { await ac.resume(); } catch { /* it starts on the next tap */ }
  const buf = await recordSound(kidId, key, ac.sampleRate);
  if (token !== T.token) return;
  T.loading = false;
  if (!buf) {
    T.failed.add(`${kidId}|${key}`);
    if (inList(mode)) { nextTrack(token, misses + 1); return; }
    clear();
    changed();
    return;
  }
  const last = mode === 'list' && T.at >= T.list.length - 1;
  const pass = shapePass(buf.getChannelData(0), buf.sampleRate, { loop: mode === 'loop' || (inList(mode) && !last) });
  const b = ac.createBuffer(1, pass.length, buf.sampleRate);
  b.copyToChannel(pass, 0);
  const src = ac.createBufferSource();
  src.buffer = b;
  src.loop = mode === 'loop';
  const gain = ac.createGain();
  gain.gain.value = volGain(deckOf(kidId).vol);
  src.connect(gain).connect(ac.destination);
  src.start(ac.currentTime + 0.05);
  Object.assign(T, { src, gain });
  if (mode !== 'loop') {
    src.onended = () => {
      if (T.src !== src) return;
      if (inList(mode)) { nextTrack(token); return; }
      clear();
      changed();
    };
  }
  changed();
}

/** The playlist's next record (back to the first on repeat; the end, once through). */
function nextTrack(token, misses = 0) {
  if (token !== T.token || !inList(T.mode)) return;
  const n = T.list.length;
  if (!n || misses >= n) { // nothing in it can be played
    T.failed.add(`${T.kid}|${LIST}`);
    clear();
    changed();
    return;
  }
  let at = T.at + 1;
  if (at >= n) {
    if (T.mode !== 'listloop') { clear(); changed(); return; }
    at = 0;
  }
  T.at = at;
  startTrack(T.kid, T.list[at], T.mode, token, misses);
}

/** Put a record on: once, or on repeat ('loop'). */
export function playRecord(kidId, key, mode = 'once') {
  if (!musicContext() || !validRecord(key)) return Promise.resolve();
  const token = ++T.token;
  Object.assign(T, { list: [], at: -1 });
  return startTrack(kidId, key, mode, token);
}

/**
 * Play the kid's playlist from its first record (or `from`): once through, or on repeat as the
 * house music. Records that are gone are skipped.
 */
export async function playList(kidId, { repeat = false, from = 0 } = {}) {
  if (!musicContext()) return;
  const token = ++T.token;
  const mode = repeat ? 'listloop' : 'list';
  stopSource();
  // (it shows as getting ready at once, so the house doesn't start the village song meanwhile)
  Object.assign(T, { kid: kidId, key: '', mode, list: [], at: -1, loading: true });
  T.failed.delete(`${kidId}|${LIST}`);
  stopMusic();
  changed();
  const list = keepFound(deckOf(kidId).list, await loadRecords(kidId));
  if (token !== T.token) return;
  T.list = list;
  T.at = Math.max(-1, Math.min(list.length - 1, from) - 1);
  nextTrack(token);
}

/** Skip to the playlist's next record. */
export function skipTrack() {
  if (!inList(T.mode) || !T.list.length) return;
  const token = ++T.token;
  stopSource();
  nextTrack(token);
}

/** Lift the needle: nothing plays (the house's music is decided again by app.js). */
export function stopRecord() {
  if (!T.kid && !T.src) return;
  T.token += 1;
  clear();
  for (const fn of watchers) fn();
}

/** The turntable's loudness changed: what's playing follows at once. */
export function setRecordVolume(kidId, vol) {
  const v = Math.max(0, Math.min(VOL_TOP, Math.round(vol)));
  setDeck(kidId, { vol: v });
  if (T.gain && T.kid === kidId) {
    const p = T.gain.gain;
    const t = T.gain.context.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(volGain(v), t + 0.08);
  }
}

/** What's on now: { kid, key, mode, loading, at (the playlist's place, -1 when not in one) } (key '' when nothing). */
export const nowPlaying = () => ({ kid: T.kid, key: T.key, mode: T.mode, loading: T.loading, at: inList(T.mode) ? T.at : -1 });

/** Whether this kid's record is going round (for the spinning record and the notes in the house). */
export const spinning = (kidId) => Boolean(T.src && T.kid === kidId);

/**
 * The house's music, from app.js each time it decides what plays: true when the turntable has
 * it (then the village song stays off), false when the village song should play (muffled).
 * inHouse: the buddy is in its own house and the kid's screen is showing, with sound on.
 */
export function houseRecord(kid, inHouse) {
  if (!kid || !inHouse || !hasTurntable(kid)) { stopRecord(); return false; }
  if (T.kid && T.kid !== kid.id) stopRecord();
  if (T.kid === kid.id && (T.src || T.loading)) return true;
  const { loop } = deckOf(kid.id);
  if (!loop || T.failed.has(`${kid.id}|${loop}`)) return false;
  if (loop === LIST) playList(kid.id, { repeat: true });
  else playRecord(kid.id, loop, 'loop');
  return true;
}

// ---------- the turntable's screen (a pop-up in the house) ----------

/** A record's button: its sign above a short word, so three fit side by side on a phone. */
const lab = (sign, word) => `<span class="tt-sign" aria-hidden="true">${sign}</span><span>${word}</span>`;

const GROUPS = [
  ['song', '🎹 My songs'],
  ['mix', '🎛️ Studio mixes'],
  ['tune', '🤖 Note-o-Matic tunes'],
];

/** Open the turntable for a kid: their records, once or on repeat, their playlist, and the loudness. */
export function openTurntable(kidId) {
  const kid = kidById(kidId);
  if (!kid) return;
  if (state.settings?.sound === false) { toast('The sound is off. A parent can turn it on in Settings.'); return; }
  let records = null;
  let added = ''; // the record just added to the playlist, to say so on its button for a moment
  let addedTimer = 0;
  openModal(`<div class="tt" data-kid="${esc(kid.id)}">
    <div class="tt-top"><span class="tt-icon" aria-hidden="true">🎶</span><h2>Turntable</h2></div>
    <label class="tt-vol"><span aria-hidden="true">🔈</span><input type="range" min="0" max="${VOL_TOP}" step="1" value="${deckOf(kid.id).vol}" data-tt-vol aria-label="Turntable loudness"><span aria-hidden="true">🔊</span></label>
    <div class="tt-body"><p class="muted">Looking for your music…</p></div>
    <button class="btn" data-action="modal-close">Done</button>
  </div>`, () => { watchers.delete(paint); clearTimeout(addedTimer); });
  const root = $modal.querySelector('.tt');
  const nameOf = (key) => records.find((r) => r.key === key)?.name || '';

  function row(r, now, deck) {
    const on = now.kid === kid.id && now.key === r.key && !inList(now.mode);
    const looping = deck.loop === r.key;
    const playingOnce = on && now.mode === 'once';
    const full = deck.list.length >= LIST_MOST;
    return `<div class="tt-row ${on ? 'on' : ''}">
      <span class="tt-disc ${on && !now.loading ? 'spin' : ''}" aria-hidden="true"></span>
      <span class="tt-name"><b>${esc(r.name)}</b><small>${on && now.loading ? 'Getting it ready…' : esc(r.about)}</small></span>
      <div class="tt-btns">
        <button class="btn ghost small-btn" data-tt="${playingOnce ? 'stop' : 'once'}" data-key="${esc(r.key)}">${lab(playingOnce ? '■' : '▶', playingOnce ? 'Stop' : 'Play once')}</button>
        <button class="btn ${looping ? '' : 'ghost'} small-btn" data-tt="loop" data-key="${esc(r.key)}" aria-pressed="${looping}">${lab('🔁', looping ? 'House music ✓' : 'House music')}</button>
        <button class="btn ghost small-btn tt-add" data-tt="add" data-key="${esc(r.key)}" ${full ? 'disabled' : ''} aria-label="Add ${esc(r.name)} to my playlist">${added === r.key ? lab('✓', 'Added') : lab('➕', 'Playlist')}</button>
      </div>
    </div>`;
  }

  function playlistHtml(now, deck) {
    const list = deck.list;
    const playing = now.kid === kid.id && inList(now.mode);
    const looping = deck.loop === LIST;
    const items = list.map((key, i) => {
      const on = playing && now.at === i;
      return `<li class="tt-pl-row ${on ? 'on' : ''}">
        <span class="tt-num">${on ? (now.loading ? '…' : '<span class="tt-disc spin" aria-hidden="true"></span>') : i + 1}</span>
        <span class="tt-name"><b>${esc(nameOf(key))}</b></span>
        <button class="btn ghost tt-icon-btn" data-tt="up" data-at="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">▲</button>
        <button class="btn ghost tt-icon-btn" data-tt="down" data-at="${i}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Move down">▼</button>
        <button class="btn ghost tt-icon-btn" data-tt="drop" data-at="${i}" aria-label="Take off the playlist">✕</button>
      </li>`;
    }).join('');
    return `<section class="tt-pl">
      <h3>📜 My playlist <small>${list.length ? `${list.length} of ${LIST_MOST}` : ''}</small></h3>
      ${list.length ? `<ol class="tt-pl-list">${items}</ol>
        <div class="tt-pl-go">
          <button class="btn ${playing && now.mode === 'list' ? '' : 'ghost'} small-btn" data-tt="${playing && now.mode === 'list' ? 'stop' : 'list'}">${playing && now.mode === 'list' ? '■ Stop' : '▶ Play playlist'}</button>
          ${playing && list.length > 1 ? '<button class="btn ghost small-btn" data-tt="next">⏭ Next</button>' : ''}
          <button class="btn ${looping ? '' : 'ghost'} small-btn" data-tt="listloop" aria-pressed="${looping}">${looping ? '🔁 House music ✓' : '🔁 House music'}</button>
        </div>`
      : '<p class="tt-pl-empty">Tap <b>➕ Playlist</b> on your music below to add it here. Then play them all in your own order!</p>'}
    </section>`;
  }

  function paint() {
    if (!root.isConnected) { watchers.delete(paint); return; }
    const body = root.querySelector('.tt-body');
    if (!records) return;
    const now = nowPlaying();
    const deck = deckOf(kid.id);
    const mine = now.kid === kid.id;
    let status;
    if (mine && inList(now.mode)) {
      const name = nameOf(now.key);
      status = `${now.mode === 'listloop' ? '🔁 Playlist on repeat' : '📜 Playlist'}${name ? `: <b>${esc(name)}</b>` : ''}${now.at >= 0 ? ` <small>(${now.at + 1} of ${T.list.length})</small>` : ''}`;
    } else if (mine && now.key && nameOf(now.key)) {
      status = `${now.mode === 'loop' ? '🔁 On repeat' : '▶ Playing'}: <b>${esc(nameOf(now.key))}</b>`;
    } else if (deck.loop === LIST) {
      status = '🔁 House music: <b>my playlist</b>';
    } else if (deck.loop && nameOf(deck.loop)) {
      status = `🔁 House music: <b>${esc(nameOf(deck.loop))}</b>`;
    } else {
      status = '🌳 You can just hear the village music from outside.';
    }
    const groups = GROUPS.map(([g, title]) => {
      const rs = records.filter((r) => r.group === g);
      return rs.length ? `<h3>${title}</h3>${rs.map((r) => row(r, now, deck)).join('')}` : '';
    }).join('');
    body.innerHTML = records.length ? `
      <p class="tt-status">${status}</p>
      ${playlistHtml(now, deck)}
      ${groups}
      <p class="muted small">🔁 House music plays every time you're in your house. Tap it again to go back to the village music.</p>`
      : '<p class="tt-empty">No records yet! Write a song at the composing desk, make a mix in the recording studio, or keep a tune from the Note-o-Matic, in your music house. Then come back and play it here.</p>';
  }
  watchers.add(paint);

  const setList = (list) => {
    const deck = deckOf(kid.id);
    setDeck(kid.id, { list, ...(deck.loop === LIST && !list.length ? { loop: null } : {}) });
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tt]');
    if (!b || b.disabled) return;
    e.stopPropagation();
    const key = b.dataset.key;
    const at = Number(b.dataset.at);
    const what = b.dataset.tt;
    const deck = deckOf(kid.id);
    if (what === 'once') playRecord(kid.id, key, 'once');
    else if (what === 'stop') { stopRecord(); queueMicrotask(() => sync?.()); }
    else if (what === 'loop' || what === 'listloop') {
      const pick = what === 'loop' ? key : LIST;
      if (deck.loop === pick) {
        // back to the village music
        setDeck(kid.id, { loop: null });
        stopRecord();
        queueMicrotask(() => sync?.());
      } else {
        setDeck(kid.id, { loop: pick });
        if (pick === LIST) playList(kid.id, { repeat: true });
        else playRecord(kid.id, key, 'loop');
      }
    } else if (what === 'list') playList(kid.id);
    else if (what === 'next') skipTrack();
    else if (what === 'add') {
      if (deck.list.length >= LIST_MOST) toast(`Your playlist is full (${LIST_MOST} songs).`);
      else {
        setList(addToList(deck.list, key));
        added = key;
        clearTimeout(addedTimer);
        addedTimer = setTimeout(() => { added = ''; paint(); }, 1400);
      }
    } else if (what === 'up' || what === 'down' || what === 'drop') {
      const list = what === 'drop' ? dropFromList(deck.list, at) : moveInList(deck.list, at, what === 'up' ? -1 : 1);
      setList(list);
      // a playlist that's playing keeps going, in the new order, from the record that's on
      const now = nowPlaying();
      if (now.kid === kid.id && inList(now.mode)) {
        if (!list.length) { stopRecord(); queueMicrotask(() => sync?.()); }
        else updatePlaying(list, now.at, what, at);
      }
    }
    paint();
  });
  root.querySelector('[data-tt-vol]').addEventListener('input', (e) => setRecordVolume(kid.id, Number(e.target.value)));

  loadRecords(kid.id).then((rs) => {
    records = rs;
    // a record (or playlist entry) that's gone from the music house is taken off
    const deck = deckOf(kid.id);
    if (deck.loop && deck.loop !== LIST && !records.some((r) => r.key === deck.loop)) setDeck(kid.id, { loop: null });
    const list = keepFound(deck.list, records);
    if (list.length !== deck.list.length) setList(list);
    paint();
  });
}

/**
 * The playlist was changed while it plays: the record that's on keeps playing and keeps its
 * place in the new order, so the right one comes next. `at` is where the change was.
 */
function updatePlaying(list, on, what, at) {
  let next = on;
  if (what === 'drop') {
    if (at < on) next = on - 1;
    else if (at === on) next = on - 1; // the one playing was taken off: it finishes, then the next
  } else {
    const j = at + (what === 'up' ? -1 : 1);
    if (at === on) next = j;
    else if (j === on) next = at;
  }
  T.list = list;
  T.at = Math.max(-1, Math.min(list.length - 1, next));
}
