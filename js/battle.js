// The battle screen: the tabletop games' referee on the buddy station (or any big screen), and the voice
// of the robot when it plays a side. THE TABLE IS THE GAME (Taylor, 2026-12-24: a kid played both games
// on the tablet alone). So:
// - The board is on the screen only while the table is set up. After that nothing here shows where a
//   figure stands: the kids look at the table, move the real figure, and say where it went (said()).
//   The robot calls out its moves by the names of the hexes or squares.
// - The kids roll real dice, the robot's too, and tap how many were good enough. Nothing is rolled here.
// - The first two clans always play, with paper figures for what a kid has not made (Taylor, 2026-12-24:
//   most kids have one printed figure). A newer clan's figure has to be made at the workbench first
//   (isMade()); paper ones of the first two clans fill the rest of its squad (slotOf()). Only a figure
//   its kid made keeps a record. The robot brings the same jobs as the kid.
// The screen counts the hits, the rounds, whose turn it is, the mission and the score, and shows each
// shot on its stage (battleart.js). The rules are battlerules.js; the robots skirmishai.js, starboardai.js.
//
// When the screen has a figure in the wrong place, "Fix a spot" puts it right (fixTo).
//
// Starboard between two kids is only refereed: they tap what was taken.
//
// It opens from the two games' cards on the Craft House's guide shelf (craftguides.js). The battle is
// this device's own: it is kept in localStorage after every tap, so a screen that restarts (or a kid
// who goes to look at something else) finds it again. Only the figures' records and the game's
// "We played it!" badge go on the kids, once, when a battle is finished.
//
// The station's screen is 7 inches across: the words and buttons here are big on purpose. The screen is drawn
// by this module inside a <section> that app.js's render() leaves alone (its HTML never changes).
// Buttons carry data-b="<what>:<argument>".

import { state, ui, esc, kidById, save, render, today, toast } from './ctx.js';
import * as R from './battlerules.js';
import { makeStage, spriteCss } from './battleart.js';
import { battleMap, orderWords, upName } from './battlemap.js';
import { robotStep, doStep } from './skirmishai.js';
import * as SB from './starboard.js';
import { robotMove, randomSetup, robotCrater, random } from './starboardai.js';
import { starboardMap, moveWords } from './starboardview.js';
import { SQUAD_JOBS, KIT_SQUADS, PAPER_SQUADS, LOOK, JOBS, JOB_NAME, MISSIONS, SQUAD_TRAITS, SKIES, SB_RULES, SB_ACROSS, jobSign, figureCard, moveDiagram, missionPic } from './tablegames.js';
import { GROUND } from './hexart.js';
import { recipeById, squadById, printedList, madeList } from './craftrecipes.js';
import { finishGuide } from './craftguides.js';
import { sounds } from './fx.js';

const KEY = 'kidquest.battle';
const GUIDE = { skirmish: 'portal-skirmish', starboard: 'starboard' };
export const GAME_OF = { 'portal-skirmish': 'skirmish', starboard: 'starboard' };
const NAME = { skirmish: 'Portal Skirmish', starboard: 'Starboard' };
// the second side's colors when both bring the same squad
const TWIN = { fill: '#7048e8', light: '#e5dbff', dark: '#3b1fa3' };

let B = null; // the battle
let past = []; // older copies of it, for Undo
let S = null; // the choosing before a battle: { game, sides: [{ kid, name, ai, squad, picks: [recipe ids] }] }
let M = {}; // what the screen is asking: { mode, target, order, count, told, letter, no, fix, tell, busy, pick and path (Starboard's piece) }
let el = null; // the live section
let stage = null;
let run = 0; // a number per opening, so an effect that ends late does nothing to a later screen

// ---------- keeping the battle ----------

function load() {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) || 'null');
    if ((b?.v === 3 || (b?.v && b.game === 'starboard')) && b.figs?.every((f) => recipeById(f.r) && f.job)) return b;
  } catch { /* none */ }
  return null;
}
function keep() {
  try { if (B) localStorage.setItem(KEY, JSON.stringify(B)); else localStorage.removeItem(KEY); } catch { /* it lasts while the app is open */ }
}
/** The game of a battle that waits to go on ('skirmish', 'starboard'), or ''. */
export const battleWaiting = () => (B || load())?.game || '';

/** Remembers the battle as it is, before a tap changes it. */
const mark = () => { past.push(JSON.stringify(B)); if (past.length > 40) past.shift(); };

// ---------- small things ----------

const lookOf = (side) => {
  const a = B ? B.sides.map((s) => s.squad) : S.sides.map((s) => s.squad);
  return side === 1 && a[0] === a[1] ? TWIN : LOOK[a[side]] || TWIN;
};
const sideVars = (side) => { const l = lookOf(side); return `--sq:${l.fill};--sql:${l.light};--sqd:${l.dark}`; };
/** A figure's name without its squad's first word: "Rifleman", "Ash Warrior". */
const short = (r) => (recipeById(r)?.name || '').replace(/^Ranger /, '');
const nameOf = (f) => esc(short(f.r));
const who = (side) => esc(B.sides[side].name);
const btn = (what, words, cls = '', o = {}) => `<button class="bt-btn ${cls}" data-b="${what}" ${o.off ? 'disabled' : ''}>${words}</button>`;
let hurry = null; // a tap while the screen only shows something ends the wait
const pause = (ms) => new Promise((r) => { const t = setTimeout(r, ms); hurry = () => { clearTimeout(t); hurry = null; r(); }; });
const still = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const dieHtml = (n) => `<span class="bt-die" data-n="${n}">${PIPS[n].map((p) => `<i style="grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}"></i>`).join('')}</span>`;

// ---------- choosing the sides ----------

/** Whose figures a side can bring: a kid's own; for a guest, whatever somebody in the family has made. */
const makers = (s) => (s.kid ? [kidById(s.kid)] : state.kids).filter(Boolean);
/** Whether a side's figure was made at the workbench (its print may still be on the way). */
const isMade = (s, r) => Boolean(s.name) && makers(s).some((k) => madeList(k).some((m) => m.recipe.id === r));
const madeOf = (s, squad) => Object.values(SQUAD_JOBS[squad]).filter((r) => isMade(s, r)).length;
/** Whether a side can play a clan: one of the paper ones, or any it has made a figure of. The robot plays them all. */
const canPlay = (s, squad) => Boolean(s.ai) || PAPER_SQUADS.includes(squad) || madeOf(s, squad) > 0;
/** The figure that does a job for a side: its clan's, or, where that one is not made and has no paper one, a paper clan's (a made one first). */
function slotOf(s, job) {
  const own = SQUAD_JOBS[s.squad][job];
  if (s.ai || !canPlay(s, s.squad) || PAPER_SQUADS.includes(s.squad) || isMade(s, own)) return own;
  const fill = PAPER_SQUADS.map((q) => SQUAD_JOBS[q][job]);
  return fill.find((r) => isMade(s, r)) || fill[0];
}
const slotsOf = (s) => JOBS.map((j) => slotOf(s, j));
/** The squad a side has made most figures of; the one it has now when that is as good. */
function bestSquad(s) {
  const now = canPlay(s, s.squad) ? s.squad : PAPER_SQUADS[0];
  return [now, ...KIT_SQUADS].reduce((a, q) => (madeOf(s, q) > madeOf(s, a) ? q : a));
}
/** The figures a side starts with: its troopers. When its hero is the only one it made: the hero and three troopers, as strong as five. */
function firstPicks(s) {
  if (!canPlay(s, s.squad)) return [];
  const all = slotsOf(s);
  const [heroes, troopers] = [all.filter((r) => R.weight(r) > 1), all.filter((r) => R.weight(r) < 2)];
  return heroes.some((r) => isMade(s, r)) && !troopers.some((r) => isMade(s, r)) ? [...heroes, ...troopers.slice(0, 3)] : troopers;
}
/** The robot brings the same jobs as the kid. */
function mirror() {
  const i = S.sides.findIndex((s) => s.ai);
  if (i < 0) return;
  const kid = S.sides[1 - i];
  S.sides[i].picks = JOBS.filter((j) => kid.picks.includes(slotOf(kid, j))).map((j) => SQUAD_JOBS[S.sides[i].squad][j]);
}
/** Somebody sits down on a side. */
function sit(s, who) {
  Object.assign(s, { kid: null, name: '', ai: '' }, who);
  if (!s.ai) s.squad = bestSquad(s);
  s.picks = s.ai ? [] : firstPicks(s);
}
function freshSetup(game) {
  const me = kidById(ui.kidId);
  const first = KIT_SQUADS.includes(me?.craft?.starter?.sq) ? me.craft.starter.sq : KIT_SQUADS[0];
  S = { game, sides: [first, first].map((squad) => ({ kid: null, name: '', ai: '', squad, picks: [] })) };
  if (me) sit(S.sides[0], { kid: me.id, name: me.name });
  S.sides[1].squad = KIT_SQUADS.find((q) => q !== S.sides[0].squad);
}
const LEVELS = ['easy', 'normal', 'hard'];
/** The pose a kid had printed last (its number), else the first. */
function poseOfKid(kid, r) {
  const m = kid && printedList(kid).filter((x) => x.r === r).pop();
  return Math.max(0, recipeById(r).poses.findIndex((p) => p[0] === m?.p));
}
const picksOf = (s) => (S.game === 'starboard' ? slotsOf(s) : s.picks);

function setupHtml() {
  const sb = S.game === 'starboard';
  const col = (s, i) => {
    const kid = s.kid && kidById(s.kid);
    const taken = S.sides[1 - i];
    return `<section class="bt-side s${i}" style="${sideVars(i)}">
      <div class="bt-who">${state.kids.map((k) => `<button class="bt-chip${s.kid === k.id ? ' on' : ''}" data-b="who:${i}:${esc(k.id)}" ${taken.kid === k.id ? 'disabled' : ''}>${esc(k.name)}</button>`).join('')}<button class="bt-chip${!s.kid && !s.ai && s.name ? ' on' : ''}" data-b="who:${i}:">Guest</button><button class="bt-chip${s.ai ? ' on' : ''}" data-b="robot:${i}" ${taken.ai ? 'disabled' : ''}>🤖 Robot</button>${s.ai ? `<span class="bt-levels">${LEVELS.map((l) => `<button class="bt-chip${s.ai === l ? ' on' : ''}" data-b="level:${i}:${l}">${l[0].toUpperCase()}${l.slice(1)}</button>`).join('')}</span>` : ''}</div>
      <div class="bt-squads">${KIT_SQUADS.map((q) => `<button class="bt-chip${s.squad === q ? ' on' : ''}" data-b="squad:${i}:${q}"><span>${esc(squadById(q).name)}</span></button>`).join('')}</div>
      <div class="bt-pick">${JOBS.map((j) => {
    const r = slotOf(s, j);
    const on = picksOf(s).includes(r);
    const made = kid && printedList(kid).some((m) => m.r === r);
    const can = Boolean(s.name) && canPlay(s, s.squad);
    const note = !s.name || s.ai ? JOB_NAME[j] : !can ? 'not made yet' : !isMade(s, r) ? 'paper' : `${(kid && R.recordOf(kid, r).title) || JOB_NAME[j]}${made ? ' ★' : ''}`;
    return `<button class="bt-fig${on ? ' on' : ''}" data-b="fig:${i}:${r}" ${sb || !can ? 'disabled' : ''} aria-pressed="${on}">${on ? '<span class="bt-tick">✔</span>' : ''}<i class="bt-pic" style="${spriteCss(r, poseOfKid(kid, r), 1.5)}"></i><b${longName(r)}>${esc(short(r))}</b><small>${note}</small></button>`;
  }).join('')}</div>
    </section>`;
  };
  const off = S.sides.some((s) => !s.name) ? 'Tap who is playing on each side.' : notMatched();
  return `<div class="bt-setup">
    <header class="bt-top"><button class="bt-btn plain" data-b="leave:">← Back</button><b class="bt-title">${esc(NAME[S.game])}</b><span class="bt-sp"></span>${Object.keys(NAME).map((g) => `<button class="bt-chip${S.game === g ? ' on' : ''}" data-b="game:${g}">${esc(NAME[g])}</button>`).join('')}</header>
    <div class="bt-cols">${S.sides.map(col).join('<b class="bt-vs">VS</b>')}</div>
    <footer class="bt-foot"><p>${off || footWords()}</p>${btn('start:', 'To battle!', 'go', { off: Boolean(off) && !/extra/.test(off) })}</footer>
  </div>`;
}
/** What the kids need to know before they start. */
function footWords() {
  const robot = S.sides.some((s) => s.ai);
  if (S.game === 'starboard') return 'You need the chess board. Use paper pieces for figures you haven’t made yet.';
  return `You need the map tiles and real dice.${robot ? ' The robot brings the same jobs as you.' : ''} Use paper figures for the ones you haven’t made yet.`;
}
/** What is wrong with the two squads, '' when they can play ("extra": allowed, with a word). */
function notMatched() {
  const [a, b] = S.sides.map((s) => s.picks);
  const bare = S.sides.find((s) => !canPlay(s, s.squad));
  if (bare) return `${esc(bare.name)} hasn’t made any ${esc(squadById(bare.squad).name)} yet. The ${PAPER_SQUADS.map((q) => esc(squadById(q).name)).join(' and the ')} can play with paper figures.`;
  if (S.game === 'starboard') return '';
  if (a.length < 1 || b.length < 1) return 'Each side needs a figure.';
  const d = R.mismatch(a, b);
  if (d > 1) return 'Match the sides: a hero counts as two troopers.';
  return d === 1 ? `One side has one extra${[...a, ...b].some((r) => R.weight(r) > 1) ? ' (a hero counts as two)' : ''}. Fine for a younger player!` : '';
}

function startBattle() {
  B = R.newBattle(S.game, S.sides.map((s) => {
    const kid = s.kid && kidById(s.kid);
    return { kid: s.kid, name: s.name, ai: s.ai || '', squad: s.squad, figs: slotsOf(s).filter((r) => picksOf(s).includes(r)).map((r) => ({ r, p: poseOfKid(kid, r), paper: !isMade(s, r) })) };
  }), (Math.random() * 2 ** 31) | 0);
  if (S.game === 'starboard' && B.sides.some((s) => s.ai)) SB.startSetup(B, randomSetup(B.sides[0].ai ? 0 : 1, random(B.seed)));
  past = [];
  M = {};
  keep();
  build();
}

// ---------- the battle's screen ----------

/** Draws the whole screen afresh: the choosing, or the battle's frame with its stage. */
function build() {
  stage?.stop(); stage = null;
  run += 1;
  if (!el) return;
  if (!B) { if (!S) freshSetup('skirmish'); el.innerHTML = setupHtml(); return; }
  el.innerHTML = `<div class="bt-play" data-game="${B.game}">
      <header class="bt-top"></header>
      <div class="bt-col s0" style="${sideVars(0)}"></div>
      <main class="bt-mid"><div class="bt-stage"><canvas aria-hidden="true"></canvas><div class="bt-over"></div></div><div class="bt-field"></div><div class="bt-panel"></div></main>
      <div class="bt-col s1" style="${sideVars(1)}"></div>
      <div class="bt-sheet" hidden></div>
    </div>`;
  stage = makeStage(el.querySelector('canvas'), { squads: B.sides.map((s) => s.squad), sound: (n) => sounds[n]?.(), still: still() });
  if (B.phase === 'over') ended();
  draw();
  if (B.shot && !M.busy) shotOn(); // a shot was half told when the screen closed
}

/** Whether the screen knows Starboard's board: a kid plays against the robot. */
const onBoard = () => B.game === 'starboard' && Boolean(B.craters);
/** The side of the kid who plays against the robot: that kid's seat is at the bottom of the board. */
const seat = () => (B.sides[0].ai ? 1 : 0);
/** Whether the table is being set up: the only time its board is on the screen, to copy. */
const onMap = () => B.phase === 'mission' || B.phase === 'place';
/** The figure that acts now: the one up, the one in the robot's order, or Starboard's picked piece. */
const front = () => R.figOf(B, B.turn?.f || M.pick) || (M.order && (onBoard() ? SB.figAt(B, M.order.i) : R.figOf(B, M.order.f))) || null;

function draw() {
  if (!el || !B || !stage) return;
  think();
  const map = onMap();
  el.querySelector('.bt-play').dataset.view = map ? 'map' : 'stage';
  el.querySelector('.bt-field').innerHTML = !map ? '' : onBoard() ? starboardMap(B, seat(), [lookOf(0), lookOf(1)], placeMarks()) : battleMap(B, [lookOf(0), lookOf(1)]);
  el.querySelector('.bt-top').innerHTML = topHtml();
  for (const s of [0, 1]) { const c = el.querySelector(`.bt-col.s${s}`); c.innerHTML = colHtml(s); c.classList.toggle('up', B.phase === 'turn' && B.side === s); c.dataset.n = String(B.figs.filter((f) => f.side === s).length > 4 ? 6 : 4); }
  el.querySelector('.bt-panel').innerHTML = panelHtml();
  el.querySelector('.bt-panel').dataset.side = B.phase === 'turn' ? String(B.side) : '';
  el.querySelector('.bt-panel').style.cssText = B.phase === 'turn' ? sideVars(B.side) : '';
  el.querySelector('.bt-play').dataset.phase = B.phase;
  el.querySelector('.bt-play').dataset.mode = M.mode || '';
  if (B.phase !== 'over' && !M.busy) {
    const up = front();
    const t = M.target && R.figOf(B, M.target);
    [0, 1].forEach((s) => stage.set(s, up?.side === s ? up : t?.side === s && !t.out ? t : null));
  }
  overlay();
}
/** The names under the figures on the stage, or a big word over it. */
function overlay() {
  const up = front();
  const t = M.target && R.figOf(B, M.target);
  const tag = (f) => (f ? `<button class="bt-name s${f.side}" style="${sideVars(f.side)}" data-b="card:${f.id}" ${M.busy || M.count ? 'disabled' : ''}>${nameOf(f)} ⓘ</button>` : '');
  el.querySelector('.bt-over').innerHTML = B.phase === 'over' ? `<b class="bt-big winner">${B.winner === 'tie' ? 'A draw!' : `${who(B.winner)} wins!`}</b>`
    : `${M.big ? `<b class="bt-big">${M.big}</b>` : ''}${M.busy && !M.target && !up ? '' : tag(up) + tag(t)}`;
}

const SKY_ICON = { wind: '💨', fog: '🌫️', surge: '⚡', mend: '✨' };
function topHtml() {
  const sb = B.game === 'starboard';
  const m = B.mission && MISSIONS[R.MISSION_IDS.indexOf(B.mission)];
  const rounds = Math.max(R.ROUNDS, B.round);
  const mid = sb ? `<b class="bt-round">Turn ${(B.moves || 0) + 1}</b>${B.quiet >= 10 && !M.busy ? `<span class="bt-chip">Nothing happened for ${B.quiet} of ${R.QUIET_TURNS} turns</span>` : ''}`
    : `<b class="bt-round">Round ${B.round}</b><span class="bt-dots" aria-label="Round ${B.round} of ${rounds}">${Array.from({ length: rounds }, (_, i) => `<i class="${i + 1 < B.round ? 'past' : i + 1 === B.round ? 'on' : ''}"></i>`).join('')}</span>${m ? `<button class="bt-chip bt-mis" data-b="mission:">${missionPic(R.MISSION_IDS.indexOf(B.mission))}${esc(m[0])}: first to ${R.GOALS[B.mission]}</button>` : ''}${B.phase === 'turn' && sky() ? `<button class="bt-chip bt-sky" data-b="mission:">${SKY_ICON[B.sky]} ${sky()[1]}</button>` : ''}`;
  return `<button class="bt-btn plain" data-b="menu:" aria-label="Menu">☰</button>${mid}<span class="bt-sp"></span>
    ${B.phase === 'mission' ? '' : `<span class="bt-score">${scoreHtml(0)}<i>:</i>${scoreHtml(1)}</span>`}
    <span class="bt-sp"></span><button class="bt-btn plain" data-b="undo:" ${past.length && !M.busy ? '' : 'disabled'}>↶ Undo</button>`;
}
const points = (s) => B.score[s];
const scoreHtml = (s) => `<b class="s${s}" style="${sideVars(s)}"><small>${who(s)}</small>${B.game === 'starboard' ? `<small>across</small>${R.acrossOf(B, s)}/${SB_ACROSS}` : points(s)}</b>`;

function colHtml(s) {
  const list = B.figs.filter((f) => f.side === s);
  return `<h3>${who(s)}</h3><div class="bt-figs">${list.map((f) => figHtml(f)).join('')}</div>`;
}
/** Whether a tap on a figure means something now, and what. */
function tapFor(f) {
  if (M.busy || M.count || f.away || f.out || B.phase !== 'turn') return '';
  if (M.mode === 'fix') return M.fix || (onBoard() && f.sq == null) ? '' : 'fix';
  if (onBoard()) return f.side === B.side && !robotUp() ? 'up' : '';
  if (B.game === 'starboard') return f.side === B.side ? (B.turn?.took ? '' : 'up') : B.turn ? 'take' : '';
  if (robotUp() || (M.mode && M.mode !== 'shoot')) return '';
  if (f.side === B.side) return M.mode || f.done || (R.busy(B) && B.turn.f !== f.id) ? '' : 'up';
  if (canAim()) return 'target';
  return !M.mode && B.turn && B.turn.left < 1 && !f.done ? 'next' : '';
}
/** Whether the figure up now has a shot left (whether it reaches anybody is for the kid to see on the table). */
const canAim = () => Boolean(B.turn && B.turn.left > 0 && !B.turn.shot && R.figOf(B, B.turn.f).at);
/** A long word in a figure's name is written smaller, so it stays on one line. */
const longName = (r) => { const n = Math.max(...short(r).split(' ').map((w) => w.length)); return n > 9 ? ' class="longer"' : n > 8 ? ' class="long"' : ''; };
function figHtml(f) {
  const can = tapFor(f);
  const up = B.phase === 'turn' && front() === f;
  const cls = [f.out ? 'out' : '', f.away ? 'away' : '', f.done ? 'done' : '', up ? 'up' : '', can ? `can to-${can}` : '', M.target === f.id ? 'aimed' : '', M.hurt === f.id ? 'hurt' : ''].join(' ');
  const hits = B.game === 'starboard' ? '' : `<span class="bt-hearts" aria-label="${f.max - f.hits} hits left">${Array.from({ length: f.max }, (_, i) => `<i class="${i < f.max - f.hits ? 'full' : ''}"></i>`).join('')}</span>`;
  const marks = [
    B.phase === 'place' && f.sq != null && !(B.step === 'mine' && B.sides[f.side].ai) ? `<i class="bt-at">${SB.squareName(f.sq, seat())}</i>` : '',
    f.sparks ? '<i class="bt-spk">✦</i>' : '', B.buddy === f.id ? '<i>🤖</i>' : '',
  ].join('');
  return `<button class="bt-fig ${cls}" data-b="tap:${f.id}" data-id="${f.id}" ${can ? '' : 'disabled'}><i class="bt-pic" style="${spriteCss(f.r, f.p, 1.5)}"></i><span class="bt-marks">${marks}</span><b${longName(f.r)}>${nameOf(f)}</b>${f.out ? `<small>${B.game === 'starboard' ? 'beamed home' : 'back next round'}</small>` : f.away ? `<small>${B.game === 'starboard' ? 'got across!' : 'got away!'}</small>` : hits}</button>`;
}

// ---------- the panel under the stage: what the screen asks now ----------

const leads = () => { const [a, b] = [points(0), points(1)]; return a === b ? `It's ${a} all.` : `${who(a > b ? 0 : 1)} leads ${Math.max(a, b)} to ${Math.min(a, b)}.`; };
/** Who comes back this round. */
const backWords = () => (B.back?.length ? `Back beside the map: ${B.back.map((id) => nameOf(R.figOf(B, id))).join(', ')}.` : '');
const ask = (words, inner = '', small = '') => `<p class="bt-ask">${words}</p>${small ? `<p class="bt-small">${small}</p>` : ''}${inner}`;

/** What to ask for a job action that needs a hex. */
const JOB_TAP = { tunnel: 'Which hex does it come up on?', lift: 'Which hex is the friend on that the tree lifts?', door: 'Which hex is the other door on?', fire: 'Which way does the fire fly? Say the hex next to it.' };

function panelHtml() {
  if (M.count) return countHtml();
  if (M.busy) return ask(M.tell || '');
  if (B.phase === 'over') return overHtml();
  if (B.phase === 'mission') return missionHtml();
  if (B.phase === 'ready') return sbReadyHtml();
  if (B.phase === 'place') return sbPlaceHtml();
  if (B.phase === 'ahead') return ask('Nothing was taken for a long time, and both sides lost the same number. Whose hero is farther ahead?', `<div class="bt-row">${[0, 1].map((s) => `<button class="bt-btn side" style="${sideVars(s)}" data-b="ahead:${s}">${who(s)}</button>`).join('')}${btn('ahead:tie', 'The same')}</div>`);
  if (B.phase === 'roll') return rollHtml();
  if (M.mode === 'fix') return fixHtml();
  if (B.game === 'starboard') return onBoard() ? sbBoardHtml() : sbTurnHtml();
  if (M.order) return orderHtml();
  const f = B.turn && R.figOf(B, B.turn.f);
  if (!f) return ask(`${who(B.side)}, tap the figure that goes now.`, '', B.spot == null ? '' : portalWords());
  if (M.mode === 'job') return pad(JOB_TAP[R.jobAction(f).kind] || 'Which hex is it on?');
  if (M.mode === 'move') return pad(f.at ? `Move your ${nameOf(f)} on the table. Which hex is it on now?` : `Put your ${nameOf(f)} on the map. Which hex is it on?`);
  if (M.mode === 'shoot') return ask(`Who does your ${nameOf(f)} shoot? Tap the enemy.`, `<div class="bt-row">${btn('back:', '← Back')}</div>`, M.no || 'Count the hexes and look for rocks in the way.');
  return turnHtml(f);
}
/** This round's portal weather, or null when it is clear. */
const sky = () => (B.sky && B.sky !== 'clear' && B.phase !== 'over' ? SKIES[B.skyDie - 1] : null);
const PLACES = ['top', 'center', 'bottom'];
/** The portal missions: where it is, and who is on its tile. */
function portalWords() {
  const [a, b] = R.portalCount(B);
  return `The portal is on ${R.middleGates(B)[B.spot].id}, the ${PLACES[B.spot]} tile. On that tile: ${who(0)} ${a}, ${who(1)} ${b}.${nextWords()}`;
}
/** Where the runaway portal goes next round. */
function nextWords() {
  if (B.nextSpot == null) return '';
  return B.nextSpot === B.spot ? ' Next round it stays there.' : ` Next round it jumps to ${R.middleGates(B)[B.nextSpot].id}, the ${PLACES[B.nextSpot]} tile.`;
}
const dots = (t) => `<span class="bt-left" aria-label="${t.left} actions left">${Array.from({ length: Math.max(t.left + t.acts, 1) }, (_, i) => `<i class="${i < t.left ? 'on' : ''}"></i>`).join('')}</span>`;

/** A figure's turn: it is played on the table, the buttons say what it did. */
function turnHtml(f) {
  const t = B.turn;
  const j = R.jobAction(f);
  const go = !R.whyNot(B, 'move'); const aim = canAim();
  const words = f.up && !t.acts ? `Take its ${upName(f)} off the map now.`
    : t.left < 1 ? (go ? 'It may slip away: 1 hex, free.' : 'No actions left.')
      : !f.at ? 'It steps onto the map at its own outside edge.' : `A move goes ${hexes(R.stepOf(B, f))}. Its gun reaches ${hexes(R.reachOf(f, B) + 1)}.`;
  const why = j && R.whyNot(B, 'job');
  return `<div class="bt-row"><button class="bt-card" data-b="card:${f.id}">${nameOf(f)} ⓘ</button>${dots(t)}</div>
    <p class="bt-small">${words}</p>
    <div class="bt-row">${go ? btn('go:', '👣 Move', t.left < 1 ? '' : 'go') : ''}${aim ? btn('aim:', '🎯 Shoot', 'go') : ''}
    ${R.missionMoves(B).map((m) => btn(`mis:${m.id}`, `✦ ${esc(m.name)}`, 'go')).join('')}
    ${j && f.at && !(why && /^Once/.test(why)) ? btn('job:', `${esc(j.name)}${why ? `<small>${esc(why)}</small>` : j.free ? '<small>free</small>' : ''}`, '', { off: Boolean(why) }) : ''}
    ${t.left < 1 && R.canOrder(B) ? btn('order:', '📣 Leader: one more!') : ''}
    ${btn('end:', 'Done', t.left < 1 ? 'go glow' : '')}</div>`;
}
const hexes = (n) => (n === 1 ? '1 hex' : `${n} hexes`);
const count = (n, one, many) => (n === 1 ? `1 ${one}` : `${n || 'No'} ${many}`);
const theDice = (n) => (n === 1 ? '1 die' : `${n} dice`);

// ---------- where a real figure went ----------

/** Letters and numbers to say a hex or a square, as they are written on the table. */
function pad(words, more = '') {
  const sb = B.game === 'starboard';
  const list = [...(sb ? 'ABCDEFGH' : 'ABCDEFG')];
  return `<p class="bt-ask">${words}</p>${M.no ? `<p class="bt-small bt-no">${M.no}</p>` : ''}
    <div class="bt-pad" style="--n:${list.length}">${list.map((l) => `<button class="bt-btn${M.letter === l ? ' on' : ''}" data-b="letter:${l}"${sb ? '' : ` style="background:${GROUND[l]}"`}>${l}</button>`).join('')}${list.map((_, i) => btn(`number:${i + 1}`, `${i + 1}`, '', { off: !M.letter })).join('')}</div>
    <div class="bt-row">${btn('back:', '← Back', 'plain')}${more}${M.no && M.mode !== 'fix' ? btn('fix:', '📍 Fix a spot', 'plain') : ''}</div>`;
}
/**
 * Somebody says where a real figure is now: a hex ("C4") or a square's number. Everything the screen
 * learns about the table comes in here. Today the kids tap it; a board that feels its figures can call
 * the same rules (R.moveTo, SB.moveSaid) without a tap.
 */
function said(place) {
  M.letter = null; M.no = '';
  if (M.mode === 'fix') fixTo(place);
  else if (onBoard()) squareSaid(place);
  else if (M.mode === 'job') jobAt(place);
  else moveSaid(place);
}
function moveSaid(id) {
  const why = R.whyNotThere(B, id);
  if (why) {
    const x = R.standsOn(B, id); const f = R.figOf(B, B.turn.f);
    M.no = { here: 'That is where it was.', rock: `${id} is a rock.`, wall: `There is a wall on ${id}.`, taken: x && `The ${nameOf(x)} stands on ${id}.`, edge: `It comes on at its own outside edge, and ${id} is too far in.`, far: `${id} is too far. A move goes ${hexes(R.canSlip(B) ? 1 : R.stepOf(B, f))}, not through rocks or enemies.` }[why];
    draw(); return;
  }
  mark(); walkTo(id); M = {}; ended(); keep(); draw();
}
function fixHtml() {
  const f = R.figOf(B, M.fix);
  if (!f) return ask('Did the screen get a figure wrong? Tap that figure.', `<div class="bt-row">${btn('back:', '← Back')}</div>`, 'Then say where it really stands on the table.');
  return pad(`Where does the ${nameOf(f)} really stand?`, B.game === 'starboard' ? '' : btn('beside:', 'Beside the map', 'plain'));
}
/** A figure goes where it really stands; whoever the screen had there is asked for next. */
function fixTo(place) {
  mark();
  const x = (B.game === 'starboard' ? SB : R).putAt(B, M.fix, place);
  if (x === null) { past.pop(); M.no = 'Nobody can stand there. Look again.'; draw(); return; }
  M = x ? { mode: 'fix', fix: x, no: 'The screen thought it was there.' } : {};
  if (!x) toast('Fixed!');
  keep(); draw();
}

// ---------- real dice ----------

/**
 * Asks how many dice were good enough. o: { words, small, n (dice), need, then(good), side (who rolls),
 * back (the shot can still be called off), fix (it is the robot's order: a figure may stand elsewhere), keep (or not roll at all: what then) }.
 */
function askCount(o) { M = { ...M, busy: false, tell: '', count: o }; draw(); }
function countHtml() {
  const o = M.count;
  return `<p class="bt-ask">${o.words}</p>${o.small ? `<p class="bt-small">${o.small}</p>` : ''}
    <div class="bt-row bt-good"><span>How many show</span>${[1, 2, 3, 4, 5, 6].filter((n) => n >= o.need).map((n) => dieHtml(n)).join('')}<span>?</span></div>
    <div class="bt-row bt-counts">${o.back ? btn('back:', '← Back', 'plain') : ''}${Array.from({ length: o.n + 1 }, (_, i) => btn(`count:${i}`, `${i}`, 'go')).join('')}${o.keep ? btn('keepit:', 'Don’t roll', 'plain') : ''}${o.fix ? btn('fix:', 'That’s not right', 'plain') : ''}</div>`;
}
/** The words for whoever rolls for a figure: a kid for their own, and for the robot's too. */
const rolls = (side, n) => (B.sides[side].ai ? `Roll ${theDice(n)} for the robot` : `${who(side)}, roll ${theDice(n)}`);

/** What a round starts with: who goes first, the runaway portal's gates, the weather, one die at a time. */
function rollHtml() {
  const told = M.told || {};
  const k = R.roundDice(B).find((x) => told[x] == null);
  if (k === 'first') {
    return ask(`${B.round === 1 ? 'Figures beside the map? ' : `Round ${B.round}! ${leads()} `}Each side rolls a die. Who rolled higher?`, `<div class="bt-row">${[0, 1].map((s) => `<button class="bt-btn side" style="${sideVars(s)}" data-b="told:${s}">🎲 ${who(s)}</button>`).join('')}</div>`, `${B.round > R.ROUNDS ? 'It was a tie, so one more round. ' : ''}${backWords()} The same? Roll again.`);
  }
  const words = { spot: 'Roll a die: which gate is the portal on?', next: 'Roll a die: where does the portal jump next round?', sky: 'Roll a die for the portal weather!' }[k];
  return ask(words, `<div class="bt-row">${[1, 2, 3, 4, 5, 6].map((n) => `<button class="bt-roll" data-b="told:${n}">${dieHtml(n)}</button>`).join('')}</div><div class="bt-row">${btn('back:', '← Back', 'plain')}</div>`, k === 'sky' ? '' : '1 or 2: top. 3 or 4: center. 5 or 6: bottom.');
}
async function roundOn(told) {
  const me = run;
  mark();
  R.rollFirst(B, told);
  keep();
  const more = `${B.mission !== 'runaway' ? '' : ` The portal is on ${R.middleGates(B)[B.spot].id}!${nextWords()}`}${sky() ? ` ${sky()[1]}! ${sky()[2]}` : ''}`;
  M = { busy: true, tell: `${who(B.side)} goes first!${more}` };
  music(); draw();
  await pause(more ? 3600 : 1100); // a tap goes on sooner
  if (me !== run) return;
  M = {}; draw();
}

// ---------- the computer player ----------

/** Whether the computer plays the side that goes now. */
const robotUp = () => B.phase === 'turn' && Boolean(B.sides[B.side].ai);
/**
 * Works out the robot's next order when it is up (M.order), so the screen can say it. What needs nobody's
 * hands (the end of a turn, the Leader's word) it does by itself.
 */
function think() {
  if (onBoard()) { thinkBoard(); return; }
  if (B.game !== 'skirmish' || M.busy || M.count || M.order || M.mode || B.shot) return;
  while (robotUp()) {
    const s = robotStep(B, B.sides[B.side].ai);
    const waits = s.do === 'end' && !B.turn; // a figure that does nothing: say so
    if (!waits && (s.do === 'end' || s.do === 'order')) {
      if (s.do === 'order') toast('The robot’s Leader calls: one more!');
      doStep(B, s); keep();
      if (B.phase === 'over') { ended(); return; }
      continue;
    }
    M = { order: s };
    if (s.do === 'fire') { // the dice are asked for with the order
      const b = upNow(s.f);
      M.target = s.at;
      M.count = { ...shotWords(b, s.at), fix: true, then: (n) => { mark(); if (!B.turn) R.pick(B, s.f); R.fire(B, s.at, n); shotOn(); } };
    }
    return;
  }
}
/** The battle with a figure up, to work out an order: a copy, for the real one starts when the kid says so. */
function upNow(id) {
  if (B.turn) return B;
  const b = JSON.parse(JSON.stringify(B));
  R.pick(b, id);
  return b;
}
/** A shot's words and numbers. */
function shotWords(b, id) {
  const f = R.figOf(b, b.turn.f); const x = R.figOf(b, id);
  const n = R.gunDice(b); const range = R.hexesTo(b, id) - 1;
  const why = b.turn.moved && f.job === 'heavy' ? ' It moved: 2 fewer.' : b.turn.moved && f.job === 'line' ? ' Charge: 1 more.' : '';
  const bot = B.sides[f.side].ai;
  return {
    words: bot ? `🤖 The ${nameOf(f)} on ${f.at} fires at your ${nameOf(x)} on ${x.at}! ${rolls(f.side, n)}.` : `Your ${nameOf(f)} shoots the ${nameOf(x)}! ${rolls(f.side, n)}.`,
    small: `${hexes(range + 1)} away.${why}${R.lifted(b, f) ? ' Up in the tree: 1 more.' : ''}`, n, need: R.hitNeed(f, range, x),
  };
}
function orderHtml() {
  const w = orderWords(B, M.order, (f) => nameOf(f));
  return `<p class="bt-tag">🤖 ${who(B.side)}</p><p class="bt-ask">${w.words}</p>${w.small ? `<p class="bt-small">${w.small}</p>` : ''}<div class="bt-row">${btn('obey:', w.go, 'go glow')}${btn('fix:', 'That’s not right', 'plain')}</div>`;
}

// ---------- the missions and the end ----------

function missionHtml() {
  if (!B.built) return ask('Build this map on the table!', `${btn('newmap:', 'Another map')}${btn('built:', 'It is built!', 'go')}`, 'Turn each tile until its hexes match. Names help: every hex has one.');
  if (!B.mission) {
    return ask('Roll a die for the mission, or pick one.', `<div class="bt-mlist">${MISSIONS.map((m, i) => `<button class="bt-chip" data-b="mpick:${i}">${dieHtml(i + 1)}${missionPic(i)}${esc(m[0])}</button>`).join('')}</div>`);
  }
  const i = R.MISSION_IDS.indexOf(B.mission);
  const [name, set, win] = MISSIONS[i];
  return `<p class="bt-ask">${esc(name)}</p><p class="bt-small">${esc(set)} ${esc(win)}</p>
    <p class="bt-small"><b>Set it up now: the screen won’t show the map again.</b></p>
    ${btn('mgo:', 'Ready!', 'go')}${btn('mpick:', 'Another one')}`;
}
function overHtml() {
  const star = R.starOf(B);
  const t = (M.titles || []).filter((x) => x.title !== 'Recruit'); // everybody's first battle makes a Recruit
  return `<div class="bt-end">${star?.landed ? `<div class="bt-star" style="${sideVars(star.side)}"><i class="bt-pic" style="${spriteCss(star.r, star.p, 1.5)}"></i><p><b>⭐ Star of the battle</b><br>${nameOf(star)}: ${B.game === 'starboard' ? `took ${star.landed}` : `${star.landed} ${star.landed === 1 ? 'hit' : 'hits'} stuck`}</p></div>` : ''}
    <div class="bt-titles">${t.slice(0, 4).map((x) => `<p>🎖️ ${esc(kidById(x.kid)?.name || '')}'s ${esc(short(x.r))} is now a <b>${esc(x.title)}</b></p>`).join('')}${t.length > 4 ? `<p>and ${t.length - 4} more</p>` : ''}</div></div>
    <p class="bt-small">Shake hands!</p>
    <div class="bt-row">${btn('leave:', 'All done')}${btn('again:', 'Play again', 'go')}</div>`;
}
function partyTime() {
  const list = B.winner === 'tie' ? B.figs.filter((f) => !f.out).slice(0, 6) : B.figs.filter((f) => f.side === B.winner);
  const star = R.starOf(B);
  stage.celebrate(B.winner === 'tie' ? 0 : B.winner, list.map((f) => ({ r: f.r, p: f.p, star: f === star })));
}
/** The battle has just ended: the winners' scene. Undo still works (the last tap may have been a slip). */
function ended() {
  if (B.phase !== 'over') return;
  M = { titles: R.keepRecords(JSON.parse(JSON.stringify(B)), JSON.parse(JSON.stringify(state.kids))) }; // what it will be
  partyTime();
  sounds.fanfare();
}
/** The kids leave the winners' scene: now the records go on the kids, and the game's badge. */
function settleUp() {
  if (B?.phase !== 'over' || B.kept) return;
  R.keepRecords(B, state.kids);
  for (const s of B.sides) { const kid = s.kid && kidById(s.kid); if (kid) finishGuide(kid, GUIDE[B.game], today()); }
  save();
  past = [];
  B = null;
  keep();
}

// ---------- Starboard ----------

const sbReadyHtml = () => ask('Hide your setup behind a book. Then lift the books and place two craters each.', `<div class="bt-row">${[0, 1].map((s) => `<button class="bt-btn side" style="${sideVars(s)}" data-b="sbgo:${s}">${who(s)} starts</button>`).join('')}</div>`, 'The younger player goes first.');
function sbTurnHtml() {
  const f = B.turn && R.figOf(B, B.turn.f);
  if (!f) return ask(`${who(B.side)}, tap the piece you move or fire.`);
  const [moves, takes] = SB_RULES[f.job];
  return `<div class="bt-sb">${moveDiagram(f.job)}<div><p class="bt-small"><b>${jobSign(f.job)} ${JOB_NAME[f.job]}.</b> ${moves}</p><p class="bt-small">${takes}</p>
    <p class="bt-ask">Took a piece? Tap it.</p></div></div>
    <div class="bt-row bt-under">${f.away ? '' : btn('far:', f.job === 'hero' ? '🚀 On their back row!' : '🚀 It got across!')}<span class="bt-sp"></span>${btn('sbdone:', 'Turn done', 'go')}</div>`;
}

// ---------- Starboard against the robot, on the board ----------

/** The robot works out its move when it is up. It takes a moment, so the screen says so first. */
function thinkBoard() {
  if (B.phase !== 'turn' || M.busy || M.order || M.mode) return;
  if (!SB.moves(SB.positionOf(B)).length) { toast(`${B.sides[B.side].name} can't move: the turn is skipped.`); R.sbDone(B); keep(); ended(); thinkBoard(); return; }
  if (!robotUp()) return;
  const me = run;
  M = { busy: true, tell: '🤖 The robot is thinking…' };
  setTimeout(() => {
    if (me !== run) return;
    M = { order: robotMove(B) };
    sounds.chime();
    draw();
  }, 60);
}
/** What can be tapped on the board while the table is set up. */
function placeMarks() {
  const mine = B.figs.filter((f) => f.side === seat() && f.sq != null).map((f) => f.sq);
  const all = [...Array(64).keys()];
  if (B.step === 'mine') return { hide: 1 - seat(), zone: (s) => SB.isHome(s, seat()), pick: SB.toPlace(B) ? all.filter((s) => SB.isHome(s, seat())) : mine };
  return B.step === 'craters' && SB.craterTurn(B) ? { zone: SB.isMiddle, pick: all.filter((s) => SB.craterFits(B, s)) } : {};
}
function choose(f) { if (M.path?.length) return; M = M.pick === f.id ? {} : { pick: f.id }; draw(); }
/** A tap on the board while the table is set up. */
function tapSquare(s) {
  const on = B.figs.find((f) => f.sq === s && f.side === seat());
  mark();
  if (B.step === 'mine') { if (on) on.sq = null; else SB.toPlace(B).sq = s; } else {
    B.craters.push(s);
    B.craters.push(robotCrater(B, random(B.seed + B.craters.length)));
  }
  draw();
}
/** The kid says a square: where the picked piece landed, or whom its ray took. */
function squareSaid(s) {
  const path = [...(M.path || []), s];
  const r = SB.moveSaid(B, R.figOf(B, M.pick), path);
  if (r.no) { M.no = `Its move can’t go to ${SB.squareName(s, seat())}. Look at the board again.`; draw(); return; }
  if (r.move && !r.more) { play(r.move); return; }
  M.path = path; draw();
}
/** A move is made: the kid's own, or the robot's once the kid has done it on the table. */
async function play(m) {
  const me = run;
  const f = SB.figAt(B, m.i);
  const taken = m.take.map((x) => SB.figAt(B, x));
  const mine = !B.sides[f.side].ai;
  mark();
  SB.playMove(B, m);
  keep();
  M = {};
  if (taken.length) {
    M = { busy: true };
    for (const x of taken) {
      M.target = x.id; M.tell = `${nameOf(f)} takes ${nameOf(x)}!`; M.big = null;
      stage.set(f.side, f); stage.set(x.side, x);
      draw();
      await pause(350);
      if (me !== run) return;
      await stage.shoot(f.side, 'hit', { big: f.job === 'heavy' });
      if (me !== run) return;
      M.big = 'Beamed home!'; overlay();
      await stage.home(x.side);
      if (me !== run) return;
    }
    M = {};
  } else sounds.whoosh();
  if (f.away) { sounds.find(); if (mine) toast(`${short(f.r)} got across! Take it off the board.`); }
  ended(); keep(); draw();
}
function sbPlaceHtml() {
  if (B.step === 'mine') {
    const f = SB.toPlace(B);
    return f ? ask(`Where is your ${nameOf(f)}?`, btn('deal:', '🎲 Pick for me'), 'Set up your pieces on the board, in your back two rows. Then tap where each one stands.')
      : ask('Is your setup right?', btn('placed:', 'Ready!', 'go glow'), 'Tap a piece to put it somewhere else.');
  }
  if (B.step === 'robot') return ask('Put the robot’s pieces like this.', btn('placed:', 'Done!', 'go glow'), 'From your seat. After this the screen won’t show the board.');
  const last = B.craters.length ? `Put the robot’s crater on ${SB.squareName(B.craters.at(-1), seat())}. ` : '';
  if (SB.craterTurn(B)) return ask(`${last}Tap a square for your ${last ? 'second' : 'first'} crater.`, '', 'Craters go in the middle four rows. Nothing walks or shoots through them.');
  return ask(`${last}Who starts?`, [seat(), 1 - seat()].map((s) => `<button class="bt-btn side" style="${sideVars(s)}" data-b="sbgo:${s}">${who(s)}</button>`).join(''));
}
function sbBoardHtml() {
  if (M.order) {
    const w = moveWords(B, M.order, seat(), (f) => nameOf(f));
    return `<p class="bt-tag">🤖 ${who(B.side)}</p><p class="bt-ask">${w.words}</p>${w.small ? `<p class="bt-small">${w.small}</p>` : ''}<div class="bt-row">${btn('obey:', w.go, 'go glow')}${btn('fix:', 'That’s not right', 'plain')}</div>`;
  }
  const f = M.pick && R.figOf(B, M.pick);
  if (!f) return ask(`${who(B.side)}, move a piece on the board, or fire a ray. Then tap that piece here.`, `<div class="bt-row">${btn('fix:', '📍 Fix a spot', 'plain')}</div>`);
  if (M.path?.length) return pad(`It jumped to ${SB.squareName(M.path.at(-1), seat())}. Did it jump on? Say where.`, btn('stop:', 'No, it stopped', 'go plain'));
  return pad(`Where did your ${nameOf(f)} land, or which square did it hit?`, `<button class="bt-card" data-b="card:${f.id}">${nameOf(f)} ⓘ</button>`);
}

// ---------- a shot, step by step ----------

/** Goes on with the shot in B.shot from wherever it is: a reroll, the saves, what sticks. held: its hits hang in the air already; kept: no reroll. */
async function shotOn({ held = false, kept = false } = {}) {
  const me = run;
  const s = B.shot;
  if (!s) return;
  keep();
  const f = R.figOf(B, s.f); const x = R.figOf(B, s.t);
  M = { busy: true, target: x.id };
  stage.set(f.side, f); stage.set(x.side, x);
  if (!kept && offer(s, held)) return;
  const big = f.job === 'heavy';
  if (s.stage === 'hit') {
    const hits = R.hitsOf(s);
    M.tell = count(hits, 'hit!', 'hits!');
    draw();
    // the misses fly past now; the hits wait for the target's saves
    s.dice.forEach((n, i) => { if (n < s.need) stage.shoot(f.side, 'miss', { n: i, wait: i * 0.12, big }); });
    if (hits) stage.hold(f.side, hits, big); else sounds.fizz();
    if (hits > 1 && hits === s.dice.length) { M.big = 'Full blast!'; stage.quake(); sounds.rumble(); overlay(); }
    await pause(700);
    if (me !== run) return;
    M.big = null;
    if (hits) { askSaves(s, x); return; }
    R.rollSaves(B, 0);
  } else if (s.saves.length && !held) stage.hold(f.side, s.saves.length, big);
  const res = R.finishShot(B); keep();
  M.tell = ''; draw();
  const shots = s.saves.map((n, i) => ({ how: n >= s.saveNeed ? 'save' : 'hit', i })).sort((a, b) => (a.how === 'hit') - (b.how === 'hit'));
  await stage.strike(f.side, shots.map((q) => q.how), big);
  if (me !== run) return;
  M.hurt = res.stuck ? x.id : null;
  M.big = res.home ? 'Beamed home!' : res.stuck ? count(res.stuck, 'hit sticks!', 'hits stick!') : s.saves.length ? (res.tough ? 'Tough! It shrugs it off' : "Can't touch me!") : 'Missed!';
  M.tell = res.home ? `Take the ${nameOf(x)} off the map. Back next round!` : res.stuck ? `${nameOf(x)} has ${count(x.max - x.hits, 'hit', 'hits')} left.` : `${nameOf(x)} is fine.`;
  draw();
  if (!res.stuck && s.saves.length) { stage.hop(x.side); sounds.catch(); }
  if (res.home) await stage.home(x.side); else await pause(s.saves.length ? 1100 : 700);
  if (me !== run) return;
  dropped(x);
  M = {};
  ended();
  keep();
  draw();
}
/** The hits hang in the air: the target's side rolls a die for each. */
function askSaves(s, x) {
  const n = R.hitsOf(s);
  askCount({ words: `${count(n, 'hit', 'hits')} coming at the ${nameOf(x)}! ${rolls(x.side, n)} to save.`, small: s.cover && x.job !== 'hero' ? 'It is in cover.' : '', n, need: s.saveNeed, side: x.side, then: (k) => { R.rollSaves(B, k); shotOn({ held: true }); } });
}
/** Someone may roll again: ask. True when the shot now waits for the answer. The robot always does. */
function offer(s, held) {
  const r = R.reroll(B);
  if (!r) return false;
  const hit = s.stage === 'hit';
  const n = r.kind === 'vet' ? 1 : s.dice.length - R.hitsOf(s);
  if (!hit && !held) stage.hold(R.figOf(B, s.f).side, s.saves.length, R.figOf(B, s.f).job === 'heavy');
  const back = { held: !hit };
  askCount({
    words: `${r.kind === 'hot' ? '🔥 Hot shot!' : '💎 Veteran!'} ${B.sides[r.side].ai ? 'The robot rolls' : `${who(r.side)}, you may roll`} ${n === 1 ? '1 missed die' : `the ${n} missed dice`} again.`,
    small: B.sides[r.side].ai ? 'Roll for it.' : `${r.kind === 'hot' ? 'Once a game' : 'Once a round'}. Or keep it for later.`,
    n, need: hit ? s.need : s.saveNeed, side: r.side,
    then: (k) => { R.useReroll(B, k); shotOn(back); },
    ...(B.sides[r.side].ai ? {} : { keep: () => shotOn({ ...back, kept: true }) }),
  });
  return true;
}
/** A figure that was beamed home left something behind: say where it lies. */
function dropped(x) {
  if (x.dropped) toast(x.dropped === 'buddy' ? `The robot buddy stays on ${B.buddyAt}.` : `Its Spark stays on ${B.sparks.at(-1)}.`);
  delete x.dropped;
}
/** A figure came to a hex: a Spark may have come home with it. */
function came(before, side) {
  if (['sparks', 'rescue'].includes(B.mission) && B.score[side] > before && B.phase !== 'over') { toast(`${B.mission === 'rescue' ? 'The buddy' : 'A Spark'} is home! Put it on the center gate, ${R.middleGates(B)[1].id}.`); sounds.find(); }
}
/** The kid says the hex of a job action. */
function jobAt(hex) {
  if (!R.jobHexes(B).some((c) => c.id === hex)) { M.no = `That doesn’t work on ${hex}. Tap ⓘ on its card for the rule.`; draw(); return; }
  runJob(hex);
}
/** A job action, the kid's or the robot's (step): first the dice for everybody it hits, then it happens. */
function runJob(hex = null, step = null) {
  const b = step ? upNow(step.f) : B;
  const list = R.blastOf(b, hex); const told = [];
  const next = () => {
    const e = list[told.length];
    if (!e) { mark(); if (!B.turn) R.pick(B, step.f); jobDone(hex, told); return; }
    const f = R.figOf(B, b.turn.f); const x = R.figOf(B, e.id);
    M = { mode: 'dice', target: x.id, order: step };
    askCount({
      words: `${esc(R.jobAction(f).name)} hits the ${nameOf(x)}! ${rolls(f.side, e.dice)}.`, n: e.dice, need: e.need, side: f.side, back: !told.length,
      then: (hits) => {
        const go = (saved) => { told.push({ hits, saved }); next(); };
        if (!hits) go(0); else askCount({ words: `${count(hits, 'hit', 'hits')} coming at the ${nameOf(x)}! ${rolls(x.side, hits)} to save.`, n: hits, need: e.saveNeed, side: x.side, then: go });
      },
    });
  };
  next();
}
/** The job action of the figure up now happens. */
async function jobDone(hex, told) {
  const me = run;
  const f = R.figOf(B, B.turn.f);
  const j = R.jobAction(f);
  const before = B.score[f.side];
  const res = R.doJob(B, hex, told);
  if (!res) { past.pop(); M = {}; draw(); return; }
  keep();
  if (!res.hits.length) {
    sounds.whoosh();
    if (!B.sides[f.side].ai) toast({ tunnel: `Move it to ${hex}.`, dome: 'Put the dome marker next to it.', lift: `Put the tree marker next to the figure on ${hex}.`, door: `Put one door next to it and the other on ${hex}.`, run: 'One more action!' }[j.kind] || `Put its marker on ${hex}.`);
    M = {};
    came(before, f.side);
    ended(); keep(); draw();
    return;
  }
  const words = res.hits.map((h) => `${nameOf(R.figOf(B, h.id))}: ${h.home ? 'beamed home!' : h.stuck ? count(h.stuck, 'hit sticks', 'hits stick') : h.tough ? 'shrugs it off' : h.saves.length ? 'saved' : 'missed'}`).join(' · ');
  M = { busy: true, big: `${esc(res.name)}!`, tell: words };
  stage.set(f.side, f); stage.set(1 - f.side, null);
  sounds.rumble(); stage.glow(f.side, '#ff922b'); stage.quake();
  draw();
  await pause(3200);
  if (me !== run) return;
  for (const h of res.hits) dropped(R.figOf(B, h.id));
  M = {};
  came(before, f.side);
  ended(); keep(); draw();
}
/** The figure up now moves to a hex. */
function walkTo(id) {
  const f = R.figOf(B, B.turn.f);
  const before = B.score[f.side];
  R.moveTo(B, id);
  sounds.whoosh();
  came(before, f.side);
}

// ---------- the sheet over the screen: the menu, the mission, a figure's card ----------

function openSheet(html) { const s = el.querySelector('.bt-sheet'); s.innerHTML = `<div class="bt-paper">${html}</div>`; s.hidden = false; }
function closeSheet() { const s = el?.querySelector('.bt-sheet'); if (s) { s.hidden = true; s.innerHTML = ''; } }

// ---------- the taps ----------

const does = {
  // choosing
  game: (g) => { S.game = g; build(); },
  who: (i, id) => { const kid = id && kidById(id); sit(S.sides[i], { kid: kid?.id || null, name: kid?.name || 'Guest' }); mirror(); build(); },
  robot: (i) => { sit(S.sides[i], { name: 'Robot', ai: S.sides[i].ai || 'easy' }); mirror(); build(); },
  level: (i, l) => { S.sides[i].ai = l; build(); },
  squad: (i, q) => { const s = S.sides[i]; s.squad = q; if (!s.ai) s.picks = firstPicks(s); mirror(); build(); },
  fig: (i, r) => { const s = S.sides[i]; s.picks = s.picks.includes(r) ? s.picks.filter((x) => x !== r) : [...s.picks, r]; if (!s.ai) mirror(); build(); },
  start: () => startBattle(),
  leave: () => { leave(); },
  // the map and the mission
  newmap: () => { mark(); R.newMap(B); draw(); },
  built: () => { mark(); B.built = true; draw(); },
  mpick: (i) => { mark(); if (i === '') delete B.mission; else R.setMission(B, R.MISSION_IDS[Number(i)]); draw(); },
  mgo: () => { mark(); R.startSkirmish(B); draw(); },
  told: (v) => {
    const told = M.told || {};
    const list = R.roundDice(B);
    told[list.find((k) => told[k] == null)] = Number(v);
    sounds.dice();
    if (list.every((k) => told[k] != null)) roundOn(told); else { M = { told }; draw(); }
  },
  // a figure's turn
  tap: (id) => {
    const f = R.figOf(B, id);
    const can = f && tapFor(f);
    if (can === 'fix') { M = { mode: 'fix', fix: id }; draw(); return; }
    if (can === 'up' && onBoard()) { choose(f); return; }
    if (can === 'up') { mark(); if (B.game === 'starboard') R.sbPick(B, id); else R.pick(B, id); M = {}; }
    if (can === 'next') { mark(); R.endTurn(B); M = {}; if (B.phase === 'turn') R.pick(B, id); }
    if (can === 'target') { shootAt(id); return; }
    if (can === 'take') sbTook(f);
    draw();
  },
  // where it went, in letters and numbers
  letter: (l) => { M.letter = l; M.no = ''; draw(); },
  number: (n) => said(B.game === 'starboard' ? [...Array(64).keys()].find((s) => SB.squareName(s, seat()) === `${M.letter}${n}`) : `${M.letter}${n}`),
  go: () => { M = { mode: 'move' }; draw(); },
  aim: () => { M = { mode: 'shoot' }; draw(); },
  fix: () => { M = { mode: 'fix' }; closeSheet(); draw(); },
  beside: () => { M.no = ''; fixTo(null); },
  job: () => {
    if (R.jobAction(R.figOf(B, B.turn.f)).hex) { M = { mode: 'job' }; draw(); return; }
    runJob();
  },
  count: (n) => { const { then } = M.count; M.count = null; sounds.dice(); then(Number(n)); },
  keepit: () => { const { keep: not } = M.count; M.count = null; not(); },
  // the robot's order is done on the table
  obey: () => {
    const s = M.order;
    if (onBoard()) { play(s); return; }
    if (s.do === 'job') { runJob(s.hex || null, s); return; }
    M = {};
    mark();
    if (!B.turn) R.pick(B, s.f);
    if (s.do === 'move') walkTo(s.to); else doStep(B, s);
    if (s.do === 'mission') sounds.find();
    ended(); draw();
  },
  order: () => { mark(); R.giveOrder(B); stage.glow(B.side, '#ffd43b'); sounds.chime(); draw(); },
  mis: (id) => { mark(); const s = B.side; R.doMission(B, id); M = {}; sounds.find(); stage.glow(s, '#ffd43b'); ended(); draw(); },
  back: () => { M = M.path?.length ? { pick: M.pick } : {}; draw(); },
  end: () => { mark(); R.endTurn(B); M = {}; ended(); draw(); },
  // Starboard
  sbgo: (s) => { mark(); R.startStarboard(B, Number(s)); music(); draw(); },
  ahead: (s) => { mark(); R.sbAhead(B, s === 'tie' ? s : Number(s)); ended(); draw(); },
  sq: (s) => tapSquare(Number(s)),
  stop: () => play(SB.moveSaid(B, R.figOf(B, M.pick), M.path).move),
  deal: () => { mark(); const at = randomSetup(seat(), random(B.seed + past.length)); B.figs.filter((f) => f.side === seat()).forEach((f) => { f.sq = at[SB.numberOf(f) % 6]; }); draw(); },
  placed: () => { mark(); B.step = B.step === 'mine' ? 'robot' : 'craters'; draw(); },
  far: () => { mark(); R.sbAcross(B); sounds.fanfare(); stage.glow(B.side, '#ffd43b'); ended(); draw(); },
  sbdone: () => { mark(); R.sbDone(B); M = {}; ended(); draw(); },
  // over the screen
  card: (id) => { const f = R.figOf(B, id); const sq = recipeById(f.r).squad; openSheet(`${B.game === 'starboard' ? `<div class="bt-sb">${moveDiagram(f.job)}<div><p class="bt-ask">${nameOf(f)}</p>${SB_RULES[f.job].map((t) => `<p class="bt-small">${t}</p>`).join('')}</div></div>` : figureCard(sq, f.job)}<div class="bt-row">${btn('close:', 'OK', 'go')}</div>`); },
  mission: () => { const m = MISSIONS[R.MISSION_IDS.indexOf(B.mission)]; openSheet(`<p class="bt-ask">${esc(m[0])}</p><p class="bt-small">${esc(m[1])} ${esc(m[2])}</p>${sky() ? `<p class="bt-small"><b>${sky()[1]}:</b> ${sky()[2]}</p>` : ''}${KIT_SQUADS.filter((q) => B.figs.some((f) => recipeById(f.r).squad === q)).map((q) => `<p class="bt-small"><b>${esc(squadById(q).name)}, ${esc(SQUAD_TRAITS[q][0])}:</b> ${esc(SQUAD_TRAITS[q][1])}</p>`).join('')}<div class="bt-row">${btn('close:', 'OK', 'go')}</div>`); },
  menu: () => openSheet(`<p class="bt-ask">${esc(NAME[B.game])}</p><div class="bt-menu">${btn('close:', 'Back to the battle', 'go')}${B.phase === 'turn' && (B.game === 'skirmish' || onBoard()) && !B.shot && !M.busy ? btn('fix:', '📍 Fix where a figure stands') : ''}${btn('music:', musicOn() ? '♪ Music: on' : '♪ Music: off')}${btn('leave:', 'Pause and leave')}${btn('quit:', 'End this battle')}</div><p class="bt-small">A paused battle waits here for you. Leave the table as it is!</p>`),
  music: () => { try { localStorage.setItem(`${KEY}.music`, musicOn() ? 'off' : 'on'); } catch { /* as it was */ } music(); does.menu(); },
  quit: () => openSheet(`<p class="bt-ask">End this battle for good?</p><p class="bt-small">Nobody wins and nothing is kept.</p><div class="bt-row">${btn('close:', 'Keep playing', 'go')}${btn('quit2:', 'End it')}</div>`),
  quit2: () => { B = null; past = []; M = {}; keep(); build(); },
  close: () => closeSheet(),
  undo: () => { if (!past.length || M.busy) return; B = JSON.parse(past.pop()); M = {}; stage.calm(); keep(); draw(); if (B.shot) shotOn(); },
  again: () => { const old = B; settleUp(); S = { game: old.game, sides: old.sides.map((s, i) => ({ ...s, picks: old.figs.filter((f) => f.side === i).map((f) => f.r) })) }; B = null; M = {}; build(); },
};
async function sbTook(x) {
  const me = run;
  mark();
  const f = R.figOf(B, B.turn.f);
  R.sbTake(B, x.id);
  const over = B.phase === 'over';
  M = { busy: true, target: x.id, tell: `${nameOf(f)} takes ${nameOf(x)}!` };
  stage.set(x.side, x);
  const phase = B.phase; const turn = B.turn; B.phase = 'turn'; B.turn ||= { f: f.id, took: 1 }; // the picture first
  stage.set(f.side, f);
  draw();
  await pause(350);
  if (me === run) await stage.shoot(f.side, 'hit', { big: f.job === 'heavy' });
  if (me === run) { M.big = 'Beamed home!'; overlay(); await stage.home(x.side); }
  B.phase = phase; B.turn = turn;
  if (me !== run) return;
  M = {};
  if (over) ended();
  keep(); draw();
}

/** The figure up now shoots an enemy, if it can: the kid has judged it on the table, the screen checks. */
function shootAt(id) {
  const why = R.whyNoShot(B, id); const x = nameOf(R.figOf(B, id));
  if (why) {
    M = { mode: 'shoot', no: { off: `The ${x} is not on the map.`, far: `The ${x} is too far: ${hexes(why === 'off' ? 0 : R.hexesTo(B, id))} away.`, rock: `A rock or a wall is in the way of the ${x}.` }[why] };
    draw(); return;
  }
  M = { mode: 'dice', target: id };
  askCount({ ...shotWords(B, id), back: true, then: (n) => { mark(); R.fire(B, id, n); shotOn(); } });
}

function onTapped(e) {
  const b = e.target.closest('[data-b]');
  if (M.busy && !b) { hurry?.(); return; }
  if (!b) { if (e.target.classList.contains('bt-sheet')) closeSheet(); return; }
  e.stopPropagation();
  if (b.disabled) return;
  const [what, ...args] = b.dataset.b.split(':');
  if (M.busy && !['menu', 'close', 'leave', 'music', 'quit', 'quit2'].includes(what)) return;
  if (M.count && !['count', 'back', 'fix', 'keepit', 'menu', 'close', 'leave', 'music', 'quit', 'quit2', 'undo'].includes(what)) return;
  if (!/^(count|told)$/.test(what)) sounds.tap();
  const p = does[what]?.(...args);
  if (B && !(p instanceof Promise)) keep();
}

// ---------- music ----------

const WORLD_SONG = { rangers: 'bg-space', ember: 'bg-volcano', tide: 'bg-fjord', wild: 'bg-rainforest', castle: 'bg-castle' };
const musicOn = () => { try { return (localStorage.getItem(`${KEY}.music`) || (state.settings.music === false ? 'off' : 'on')) === 'on'; } catch { return true; } };
/** The song for the battle now: the world of the side that went first this round; '' for quiet (app.js syncMusic). */
export function battleSong() {
  if (!B || !musicOn() || ['mission', 'ready', 'place', 'over'].includes(B.phase)) return '';
  const s = B.first ? (B.first[0] > B.first[1] ? 0 : 1) : 0;
  return WORLD_SONG[B.sides[s].squad] || 'bg-meadow';
}
let resync = () => {};
const music = () => resync();

// ---------- opening and leaving ----------

export function viewBattle() { return '<section class="screen battle" data-battle></section>'; }

/** app.js calls it after every redraw. sync: its syncMusic. */
export function mountBattle(root, sync) {
  const s = root.querySelector('[data-battle]');
  if (!s) { if (el) { el = null; run += 1; stage?.stop(); stage = null; M = {}; } return; }
  if (s === el) return;
  resync = sync || resync;
  el = s;
  el.addEventListener('click', onTapped);
  M = {};
  B ||= load();
  build();
  music();
}
/** From the guide shelf: a game's battle screen (a battle that waits goes on, whichever game it is). */
export function openBattle(game) {
  B ||= load();
  past = [];
  if (!B) freshSetup(game);
  ui.view = 'battle';
  render();
  window.scrollTo(0, 0);
}
function leave() {
  settleUp();
  S = null;
  ui.view = 'guides'; ui.guideId = null;
  render();
}
