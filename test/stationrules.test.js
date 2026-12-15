// The buddy station's tap rules (js/stationrules.js): one test for each row of the tap table in
// the build plan, the five-second rule, the 20-second minimum, token links, the song's phases
// (playing, over with the music still going, quiet after the cap) and which kid's music plays,
// the chore scene's timing and seed, a timer chore's token (one tap that opens the piano timer, never
// in play), a token tapped outside the station (which screens jump, which
// stay quiet, which say why not; when a visit ends and where it goes back to), and the write plan (one tap sends only that chore's record; one
// link sends only that token's field).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REPEAT_MS, MIN_MS, OVER_MS, defaultSong, linkable, findToken, tokensFor, linkToken, unlinkToken, setSong,
  isTimerChore, freshTap, inPlayFrom, decideTap, finishRecord, songProgress, songPhase, songLead, endPart, tookText, tokenNote,
  sceneTiming, sceneSeed, TAP_JUMP, TAP_QUIET, tapScreen, outsideTap, visitOver, backView,
} from '../js/stationrules.js';
import { emptyState, applyTaskChange } from '../js/logic.js';
import { splitState, diffDocs, planWrites, migrate } from '../js/store.js';

const T0 = 1_800_000_000_000;
const bed = { id: 't_bed', name: 'Make your bed', verify: 'self' };
const dishes = { id: 't_dish', name: 'Unload dishes', verify: 'parent' };
const piano = { id: 't_piano', name: 'Piano practice', verify: 'parent', minutes: 30 };
const kid = (id, tokens) => ({ id, name: id, tasks: [bed, dishes, piano], ...(tokens ? { tokens } : {}) });

// a tap where everything is ordinary unless the test says otherwise
const tap = (over = {}) => decideTap({
  fresh: true,
  found: { kid: kid('a'), link: { task: 't_bed', song: 60 } },
  onToday: true,
  record: null,
  playing: null,
  task: bed,
  now: T0,
  ...over,
});

test('song lengths start at 1 minute for the bed and 2 for everything else; timer chores take a token too', () => {
  assert.equal(defaultSong(bed), 60);
  assert.equal(defaultSong({ name: 'Brush teeth' }), 120);
  assert.equal(defaultSong({ name: 'Bedroom tidy' }), 120, 'only the word bed');
  assert.equal(defaultSong(dishes), 120);
  assert.equal(linkable(bed), true);
  assert.equal(linkable(piano), true);
  assert.equal(linkable(null), false);
  assert.equal(isTimerChore(piano), true);
  assert.equal(isTimerChore(bed), false);
  assert.equal(isTimerChore({ minutes: 0 }), false);
  // linking a timer chore keeps the usual shape (its song is never used)
  const kids = [kid('a')];
  linkToken(kids, 'a', 'sp', 't_piano', defaultSong(piano));
  assert.deepEqual(kids[0].tokens, { sp: { task: 't_piano', song: 120 } });
});

// a timer chore's token, where everything is ordinary unless the test says otherwise
const pianoTap = (over = {}) => tap({ found: { kid: kid('a'), link: { task: 't_piano', song: 120 } }, task: piano, ...over });

test('a timer chore\'s token opens its timer: one tap, nothing saved, carrying on from the seconds it has', () => {
  assert.deepEqual(pianoTap(), { kind: 'timer' });
  assert.deepEqual(pianoTap({ record: { status: 'inprogress', seconds: 600 } }), { kind: 'timer' });
  assert.deepEqual(pianoTap({ record: { status: 'inprogress', seconds: 30 * 60 - 1 } }), { kind: 'timer' });
  assert.deepEqual(pianoTap({ fresh: false }), { kind: 'ignore' });
});

test('a timer chore\'s token: not today, done, waiting for a parent or full is a wave; another chore in play is busy; never soon or a finish', () => {
  assert.deepEqual(pianoTap({ onToday: false }), { kind: 'wave', reason: 'not-today' });
  assert.deepEqual(pianoTap({ record: { status: 'done', seconds: 1800 } }), { kind: 'wave', reason: 'done' });
  assert.deepEqual(pianoTap({ record: { status: 'pending', seconds: 1800 } }), { kind: 'wave', reason: 'done' });
  assert.deepEqual(pianoTap({ record: { status: 'inprogress', seconds: 1800 } }), { kind: 'wave', reason: 'done' }, 'the timer is full');
  const playing = { serial: 's1', task: 't_bed', startedAt: T0, song: 60 };
  assert.deepEqual(pianoTap({ playing, now: T0 + 1000 }), { kind: 'wave', reason: 'busy', playing });
  // even a record that somehow has startedAt on the piano chore is never a second tap
  const self = { serial: 'sp', task: 't_piano', startedAt: T0, song: 120 };
  assert.deepEqual(pianoTap({ playing: self, now: T0 + 1000 }), { kind: 'timer' });
  assert.deepEqual(pianoTap({ playing: self, now: T0 + MIN_MS }), { kind: 'timer' });
});

test('the five-second rule: a token resting on the phone, read every second, never counts again', () => {
  const reads = new Map();
  assert.equal(freshTap(reads, 's1', T0), true, 'first read');
  for (let i = 1; i <= 60; i += 1) assert.equal(freshTap(reads, 's1', T0 + i * 1000), false, `resting read ${i}`);
  // lifted for five seconds and tapped again: a new tap
  assert.equal(freshTap(reads, 's1', T0 + 60_000 + REPEAT_MS), true);
  assert.equal(freshTap(reads, 's1', T0 + 60_000 + REPEAT_MS + 4999), false);
  // another token is its own
  assert.equal(freshTap(reads, 's2', T0 + 60_001), true);
});

test('row: a repeat reading does nothing', () => {
  assert.deepEqual(tap({ fresh: false }), { kind: 'ignore' });
});

test('row: first tap of a token starts the chore and saves only startedAt', () => {
  assert.deepEqual(tap(), { kind: 'start', save: { startedAt: T0 } });
});

test('row: second tap too soon (under 20 seconds) is a small wave', () => {
  const playing = { serial: 's1', task: 't_bed', startedAt: T0, song: 60 };
  assert.deepEqual(tap({ playing, now: T0 + MIN_MS - 1 }), { kind: 'wave', reason: 'soon' });
});

test('row: second tap after 20 seconds checks it off, done for a chore the kid checks', () => {
  const playing = { serial: 's1', task: 't_bed', startedAt: T0, song: 60 };
  const r = tap({ playing, now: T0 + MIN_MS });
  assert.equal(r.kind, 'finish');
  assert.equal(r.took, MIN_MS);
  assert.deepEqual(r.save, { status: 'done', at: T0 + MIN_MS, by: 'token', took: MIN_MS });
});

test('row: a chore a parent checks goes to waiting for a parent', () => {
  const playing = { serial: 's2', task: 't_dish', startedAt: T0, song: 120 };
  const r = tap({ found: { kid: kid('a'), link: { task: 't_dish', song: 120 } }, task: dishes, playing, now: T0 + 90_000 });
  assert.deepEqual(r.save, { status: 'pending', at: T0 + 90_000, by: 'token', took: 90_000 });
  assert.deepEqual(finishRecord({ verify: 'self' }, 5), { status: 'done', at: 5, by: 'token' });
});

test('row: the song ended with no second tap; a second tap later still counts', () => {
  const playing = { serial: 's1', task: 't_bed', startedAt: T0, song: 60 };
  assert.equal(songProgress(playing, T0 + 61_000).left, 0);
  assert.equal(tap({ playing, now: T0 + 3 * 3600_000 }).kind, 'finish');
});

test('row: a token whose chore is done, waiting for a parent, or not on today\'s list is a small wave', () => {
  assert.deepEqual(tap({ record: { status: 'done' } }), { kind: 'wave', reason: 'done' });
  assert.deepEqual(tap({ record: { status: 'pending' } }), { kind: 'wave', reason: 'done' });
  assert.deepEqual(tap({ onToday: false }), { kind: 'wave', reason: 'not-today' });
});

test('row: a token nobody linked gets a puzzled look', () => {
  assert.deepEqual(tap({ found: null }), { kind: 'unlinked' });
});

test('a kid with a chore in play who taps another token gets a wave and the chore in play', () => {
  const playing = { serial: 's2', task: 't_dish', startedAt: T0, song: 120 };
  assert.deepEqual(tap({ playing, now: T0 + 60_000 }), { kind: 'wave', reason: 'busy', playing });
});

test('linking: one token, one chore; moving it takes it off the old chore or kid; the song length stays when the chore stays', () => {
  const kids = [kid('a'), kid('b')];
  assert.deepEqual(linkToken(kids, 'a', 's1', 't_bed', 60).map((k) => k.id), ['a']);
  assert.deepEqual(kids[0].tokens, { s1: { task: 't_bed', song: 60 } });
  assert.equal(findToken(kids, 's1').kid.id, 'a');
  assert.equal(findToken(kids, 'nope'), null);
  // same chore again keeps its length
  linkToken(kids, 'a', 's1', 't_bed');
  assert.equal(kids[0].tokens.s1.song, 60);
  // to another kid's chore
  assert.deepEqual(linkToken(kids, 'b', 's1', 't_dish', 120).map((k) => k.id).sort(), ['a', 'b']);
  assert.deepEqual(kids[0].tokens, {});
  assert.deepEqual(tokensFor(kids[1], 't_dish'), ['s1']);
  assert.equal(setSong(kids[1], 't_dish', 180), true);
  assert.equal(setSong(kids[1], 't_dish', 180), false);
  assert.equal(kids[1].tokens.s1.song, 180);
  assert.equal(unlinkToken(kids, 's1').id, 'b');
  assert.equal(unlinkToken(kids, 's1'), null);
  assert.deepEqual(kids[1].tokens, {});
});

test('chores in play are rebuilt from today\'s records: linked, on today\'s list, started, not checked off', () => {
  const a = kid('a', { s1: { task: 't_bed', song: 60 }, s2: { task: 't_dish', song: 120 } });
  const b = kid('b', { s3: { task: 't_bed', song: 60 } });
  const c = kid('c', { s4: { task: 't_bed', song: 60 } });
  const recs = {
    a: { t_bed: { startedAt: T0 }, t_dish: { startedAt: T0 + 5, status: 'done' } },
    b: { t_bed: { startedAt: T0 + 9 } },
    c: { t_bed: { startedAt: T0 } },
  };
  const out = inPlayFrom([a, b, c], (k) => recs[k.id], (k) => (k.id === 'c' ? [] : ['t_bed', 't_dish']));
  assert.deepEqual([...out.keys()], ['a', 'b']);
  assert.deepEqual(out.get('a'), { serial: 's1', task: 't_bed', startedAt: T0, song: 60 });
  // a timer chore is never in play, even with a startedAt on its record
  const p = kid('p', { s5: { task: 't_piano', song: 120 } });
  assert.equal(inPlayFrom([p], () => ({ t_piano: { startedAt: T0, seconds: 60 } }), () => ['t_piano']).size, 0);
});

test('two kids at once: the song that started first plays; when its time is up the other\'s carries on', () => {
  const playing = new Map([
    ['b', { task: 't_bed', startedAt: T0 + 10_000, song: 120 }],
    ['a', { task: 't_bed', startedAt: T0, song: 60 }],
  ]);
  assert.equal(songLead(playing, T0 + 30_000), 'a');
  assert.equal(songLead(playing, T0 + 61_000), 'b', 'a chore with time left goes before one past its time');
  // both past their time: the one started first keeps its music on, until the cap
  assert.equal(songLead(playing, T0 + 131_000), 'a');
  assert.equal(songLead(playing, T0 + 60_000 + OVER_MS - 1), 'a');
  assert.equal(songLead(playing, T0 + 60_000 + OVER_MS), 'b', 'a quiet chore plays nothing');
  assert.equal(songLead(playing, T0 + 130_000 + OVER_MS - 1), 'b');
  assert.equal(songLead(playing, T0 + 130_000 + OVER_MS), null, 'everything quiet: no music');
  assert.equal(songLead(new Map(), T0), null);
});

test('one kid: the music keeps going after the song\'s time is up, until the cap', () => {
  const playing = new Map([['a', { task: 't_bed', startedAt: T0, song: 60 }]]);
  assert.equal(songLead(playing, T0), 'a');
  assert.equal(songLead(playing, T0 + 60_000), 'a');
  assert.equal(songLead(playing, T0 + 5 * 60_000), 'a');
  assert.equal(songLead(playing, T0 + 60_000 + OVER_MS), null);
  assert.equal(OVER_MS, 10 * 60_000);
});

test('a later start whose time is up waits behind an earlier one still past its time, but not behind a quiet one', () => {
  // c started last and is still playing: it leads over both
  const playing = new Map([
    ['a', { startedAt: T0, song: 60 }],
    ['b', { startedAt: T0 + 30_000, song: 60 }],
    ['c', { startedAt: T0 + 80_000, song: 120 }],
  ]);
  assert.equal(songLead(playing, T0 + 100_000), 'c');
  assert.equal(songLead(playing, T0 + 200_000), 'a');
  assert.equal(songLead(playing, T0 + 60_000 + OVER_MS), 'b');
});

test('the phases: playing while the song\'s time lasts, over until the cap, quiet after', () => {
  const p = { startedAt: T0, song: 60 };
  assert.equal(songPhase(p, T0), 'playing');
  assert.equal(songPhase(p, T0 + 59_999), 'playing');
  assert.equal(songPhase(p, T0 + 60_000), 'over');
  assert.equal(songPhase(p, T0 + 60_000 + OVER_MS - 1), 'over');
  assert.equal(songPhase(p, T0 + 60_000 + OVER_MS), 'quiet');
  assert.equal(songPhase(p, T0 + 3 * 3600_000), 'quiet');
  // songProgress carries the phase; the ring stays full and the soft end chime stops once the time is up
  assert.deepEqual(songProgress(p, T0 + 30_000), { left: 30, part: 0.5, ending: false, phase: 'playing' });
  assert.deepEqual(songProgress(p, T0 + 90_000), { left: 0, part: 1, ending: false, phase: 'over' });
  assert.deepEqual(songProgress(p, T0 + 60_000 + OVER_MS), { left: 0, part: 1, ending: false, phase: 'quiet' });
  // no song length saved: 2 minutes, as before
  assert.equal(songPhase({ startedAt: T0 }, T0 + 119_000), 'playing');
  assert.equal(songPhase({ startedAt: T0 }, T0 + 120_000), 'over');
});

test('a second tap checks off in every phase', () => {
  const playing = { serial: 's1', task: 't_bed', startedAt: T0, song: 60 };
  for (const now of [T0 + 30_000, T0 + 90_000, T0 + 60_000 + OVER_MS + 1]) {
    assert.equal(tap({ playing, now }).kind, 'finish', songPhase(playing, now));
  }
});

test('the song\'s last part, and how long a chore took', () => {
  assert.equal(endPart(60), 15);
  assert.equal(endPart(30), 10);
  assert.equal(endPart(300), 20);
  const p = { startedAt: T0, song: 60 };
  assert.equal(songProgress(p, T0 + 30_000).ending, false);
  assert.equal(songProgress(p, T0 + 50_000).ending, true);
  assert.equal(songProgress(p, T0 + 30_000).part, 0.5);
  assert.equal(tookText(45_000), '45 s');
  assert.equal(tookText(185_000), '3 min');
  assert.equal(tookText(65 * 60_000), '1 h 5 min');
  assert.equal(tokenNote({ status: 'done', by: 'token', startedAt: T0, at: T0 + 180_000, took: 180_000 }), 'Done with a token · took 3 min');
  assert.equal(tokenNote({ status: 'pending', by: 'token', startedAt: T0, at: T0 + 30_000, took: 30_000 }), 'Done with a token · took 30 s');
  // a parent's approval keeps how long it took
  assert.equal(tokenNote({ status: 'done', by: 'parent', startedAt: T0, at: T0 + 999_000, took: 30_000 }), 'Done with a token · took 30 s · approved');
  assert.equal(tokenNote({ status: 'done', by: 'self' }), '');
  assert.equal(tokenNote({ startedAt: T0 }), '');
});

// ---------- the write plan ----------

function family() {
  const s = emptyState();
  s.kids.push({ id: 'ka', name: 'Ava', tasks: [bed, dishes], owned: [], spent: 0 });
  s.kids.push({ id: 'kb', name: 'Ben', tasks: [bed, dishes], owned: [], spent: 0 });
  s.log['2026-11-26'] = {
    ka: { tasks: { t_dish: { status: 'done', at: 1, by: 'self' } } },
    kb: { tasks: { t_bed: { status: 'done', at: 2, by: 'self' } } },
  };
  return migrate(s);
}

test('the write plan: a first tap and a second tap each send only that chore\'s record', () => {
  const s = family();
  let before = splitState(s);
  applyTaskChange(s, 'ka', '2026-11-26', 't_bed', tap().save);
  let after = splitState(s);
  let plan = planWrites(diffDocs(before, after), before, after);
  assert.deepEqual(plan, [{ path: 'days/2026-11-26_ka', op: 'update', fields: [[['entry', 'tasks', 't_bed'], { startedAt: T0 }]] }]);

  before = after;
  const playing = { serial: 's1', task: 't_bed', startedAt: T0, song: 60 };
  applyTaskChange(s, 'ka', '2026-11-26', 't_bed', tap({ playing, now: T0 + 70_000 }).save);
  after = splitState(s);
  plan = planWrites(diffDocs(before, after), before, after);
  assert.deepEqual(plan, [{ path: 'days/2026-11-26_ka', op: 'update', fields: [[['entry', 'tasks', 't_bed'], { startedAt: T0, status: 'done', at: T0 + 70_000, by: 'token', took: 70_000 }]] }]);
});

test('the write plan: linking a token sends only that token\'s field, even the kid\'s first', () => {
  const s = family();
  let before = splitState(s);
  linkToken(s.kids, 'ka', '04:a1:b2', 't_bed', 60);
  let after = splitState(s);
  let plan = planWrites(diffDocs(before, after), before, after);
  assert.deepEqual(plan, [{ path: 'kids/ka', op: 'update', fields: [[['tokens', '04:a1:b2'], { task: 't_bed', song: 60 }]] }]);

  // moving it to the other kid: a delete of the old field and a set of the new one
  before = after;
  linkToken(s.kids, 'kb', '04:a1:b2', 't_dish', 120);
  after = splitState(s);
  plan = planWrites(diffDocs(before, after), before, after);
  assert.equal(plan.length, 2);
  const ka = plan.find((w) => w.path === 'kids/ka');
  const kb = plan.find((w) => w.path === 'kids/kb');
  assert.equal(ka.fields.length, 1);
  assert.deepEqual(ka.fields[0][0], ['tokens', '04:a1:b2']);
  assert.deepEqual(kb.fields, [[['tokens', '04:a1:b2'], { task: 't_dish', song: 120 }]]);
});

test('a chore scene\'s timing: work while the song lasts, over, then quiet, each with its own phase clock', () => {
  const p = { startedAt: T0, song: 60 };
  assert.deepEqual(sceneTiming(p, T0), { phase: 'work', t: 0, part: 0, phaseT: 0 });
  assert.deepEqual(sceneTiming(p, T0 + 30_000), { phase: 'work', t: 30_000, part: 0.5, phaseT: 30_000 });
  assert.deepEqual(sceneTiming(p, T0 + 60_000), { phase: 'over', t: 60_000, part: 1, phaseT: 0 });
  assert.deepEqual(sceneTiming(p, T0 + 65_000), { phase: 'over', t: 65_000, part: 1, phaseT: 5000 });
  assert.deepEqual(sceneTiming(p, T0 + 60_000 + OVER_MS), { phase: 'quiet', t: 60_000 + OVER_MS, part: 1, phaseT: 0 });
  assert.deepEqual(sceneTiming(p, T0 + 60_000 + OVER_MS + 2500), { phase: 'quiet', t: 60_000 + OVER_MS + 2500, part: 1, phaseT: 2500 });
  // a clock a little behind the first tap (another phone's) never goes below zero
  assert.deepEqual(sceneTiming(p, T0 - 500), { phase: 'work', t: 0, part: 0, phaseT: 0 });
});

test('a chore scene\'s seed: the same all day for one kid\'s chore, different for another chore, kid or day', () => {
  const s = sceneSeed('kid_ava', 't_bed', '2026-12-09');
  assert.ok(Number.isInteger(s) && s >= 1 && s <= 9973, String(s));
  assert.equal(sceneSeed('kid_ava', 't_bed', '2026-12-09'), s);
  const others = [sceneSeed('kid_ava', 't_bed', '2026-12-10'), sceneSeed('kid_ava', 't_teeth', '2026-12-09'), sceneSeed('kid_ben', 't_bed', '2026-12-09')];
  for (const o of others) assert.notEqual(o, s);
  // over a month, the days don't all land on the same few seeds
  const month = new Set(Array.from({ length: 30 }, (_, i) => sceneSeed('kid_ava', 't_bed', `2026-12-${String(i + 1).padStart(2, '0')}`)));
  assert.ok(month.size >= 28, `${month.size} seeds in 30 days`);
});

// ---------- a token tapped outside the station ----------

test('which screens a token jumps from, which ignore it silently, and which say why not', () => {
  for (const view of ['home', 'kid', 'wardrobe']) assert.equal(tapScreen({ view }), 'jump', view);
  // the piano timer, the listening screen and the piano watch run the mic or a practice timer; the NFC test page has its own reader
  for (const view of ['timer', 'listen', 'watch', 'nfc']) assert.equal(tapScreen({ view }), 'quiet', view);
  for (const view of ['timer', 'listen', 'watch']) assert.equal(tapScreen({ view, overlay: true }), 'quiet', `${view} with a dialog`);
  assert.equal(tapScreen({ view: 'parent' }), 'parent');
  assert.equal(tapScreen({ view: 'tokens' }), 'parent', 'the Chore tokens screen is part of Parents');
  // a game, a recording, a song being made, the songbook's music, setup: finish it first
  for (const view of ['studio', 'lab', 'compose', 'songbook', 'setup']) assert.equal(tapScreen({ view }), 'screen', view);
  // a dialog (the PIN pad, a party) or a full-screen game over a screen that would jump
  for (const view of TAP_JUMP) assert.equal(tapScreen({ view, overlay: true }), 'screen', `${view} under a dialog`);
  // a screen nobody told the rules about doesn't jump
  assert.equal(tapScreen({ view: 'something-new' }), 'screen');
  assert.equal(tapScreen({ view: undefined }), 'screen');
  assert.equal(tapScreen({ view: 'station' }), 'station');
  assert.equal(TAP_JUMP.some((v) => TAP_QUIET.includes(v)), false);
});

test('a token outside the station: a start or a finish jumps; anything else is a note or nothing', () => {
  const start = tap();
  const finish = tap({ playing: { serial: 's', task: 't_bed', startedAt: T0 - MIN_MS, song: 60 } });
  assert.equal(finish.kind, 'finish');
  const go = (over) => outsideTap({ fresh: true, screen: 'jump', behind: false, tap: start, ...over });
  assert.deepEqual(go(), { kind: 'jump' });
  assert.deepEqual(go({ tap: finish }), { kind: 'jump' });
  // a token resting on the phone, or a quiet screen: nothing, not even a note
  assert.deepEqual(go({ fresh: false }), { kind: 'ignore' });
  assert.deepEqual(go({ fresh: false, screen: 'screen' }), { kind: 'ignore' });
  assert.deepEqual(go({ screen: 'quiet' }), { kind: 'ignore' });
  assert.deepEqual(go({ screen: 'quiet', tap: { kind: 'unlinked' } }), { kind: 'ignore' });
  assert.deepEqual(go({ screen: 'station' }), { kind: 'ignore' }, 'the station takes its own taps');
  // a screen with something in progress, or Parents open: a note, never a jump
  assert.deepEqual(go({ screen: 'screen' }), { kind: 'toast', reason: 'screen' });
  assert.deepEqual(go({ screen: 'parent', tap: finish }), { kind: 'toast', reason: 'parent' });
  // waiting for the family's latest copy: a note, as the station says
  assert.deepEqual(go({ behind: true }), { kind: 'toast', reason: 'behind' });
  assert.deepEqual(go({ behind: true, tap: { kind: 'unlinked' } }), { kind: 'toast', reason: 'behind' });
  // the station's waves become notes
  assert.deepEqual(go({ tap: { kind: 'unlinked' } }), { kind: 'toast', reason: 'unlinked' });
  assert.deepEqual(go({ tap: tap({ record: { status: 'done' } }) }), { kind: 'toast', reason: 'done' });
  assert.deepEqual(go({ tap: tap({ record: { status: 'pending' } }) }), { kind: 'toast', reason: 'done' });
  assert.deepEqual(go({ tap: tap({ onToday: false }) }), { kind: 'toast', reason: 'not-today' });
  assert.deepEqual(go({ tap: tap({ playing: { serial: 's', task: 't_bed', startedAt: T0 - 5000, song: 60 } }) }), { kind: 'toast', reason: 'soon' });
  assert.deepEqual(go({ tap: tap({ playing: { serial: 's', task: 't_dish', startedAt: T0 - 60_000, song: 60 } }) }), { kind: 'toast', reason: 'busy' });
  assert.deepEqual(go({ tap: { kind: 'ignore' } }), { kind: 'ignore' });
});

test('a timer chore\'s token outside the station opens its timer where a token may jump; anything else as for any token', () => {
  const timer = pianoTap();
  const go = (over) => outsideTap({ fresh: true, screen: 'jump', behind: false, tap: timer, ...over });
  assert.deepEqual(go(), { kind: 'timer' });
  // the timer screen (and the other quiet screens) ignore it; a token resting on the phone too
  assert.deepEqual(go({ screen: 'quiet' }), { kind: 'ignore' });
  assert.deepEqual(go({ fresh: false }), { kind: 'ignore' });
  assert.deepEqual(go({ screen: 'station' }), { kind: 'ignore' });
  assert.deepEqual(go({ screen: 'screen' }), { kind: 'toast', reason: 'screen' });
  assert.deepEqual(go({ screen: 'parent' }), { kind: 'toast', reason: 'parent' });
  assert.deepEqual(go({ behind: true }), { kind: 'toast', reason: 'behind' });
  assert.deepEqual(go({ tap: pianoTap({ record: { status: 'done' } }) }), { kind: 'toast', reason: 'done' });
  assert.deepEqual(go({ tap: pianoTap({ record: { status: 'inprogress', seconds: 1800 } }) }), { kind: 'toast', reason: 'done' });
  assert.deepEqual(go({ tap: pianoTap({ onToday: false }) }), { kind: 'toast', reason: 'not-today' });
  assert.deepEqual(go({ tap: pianoTap({ playing: { serial: 's', task: 't_bed', startedAt: T0 - 5000, song: 60 } }) }), { kind: 'toast', reason: 'busy' });
});

test('a visit ends by itself once the party is over, nothing is in play and no note is showing', () => {
  assert.equal(visitOver({ party: null, playing: 0, msg: null }), true);
  assert.equal(visitOver({ party: { kidId: 'a' }, playing: 0, msg: null }), false, 'the party card first');
  assert.equal(visitOver({ party: null, playing: 1, msg: null }), false, 'another kid\'s chore still in play: stay');
  assert.equal(visitOver({ party: null, playing: 0, msg: { text: 'hi' } }), false, 'a note still showing');
});

test('a visit goes back to the screen the game was on, or home when that can\'t be shown', () => {
  assert.equal(backView({ view: 'home' }, false), 'home');
  assert.equal(backView({ view: 'kid', kidId: 'a' }, true), 'kid');
  assert.equal(backView({ view: 'wardrobe', kidId: 'a' }, true), 'wardrobe');
  assert.equal(backView({ view: 'kid', kidId: 'gone' }, false), 'home', 'the kid is gone');
  assert.equal(backView({ view: 'wardrobe', kidId: 'gone' }, false), 'home');
  assert.equal(backView({ view: 'timer', kidId: 'a' }, true), 'home', 'never a screen a token doesn\'t jump from');
  assert.equal(backView(null, true), 'home');
});
