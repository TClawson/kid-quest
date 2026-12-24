// The battle screen: the tabletop games' referee on the buddy station (or any big screen). The kids
// play with the real figures on the real table; here they tap pictures. The screen rolls the dice
// with every perk counted, keeps the hits, the rounds, whose turn it is, the mission and the score,
// and shows each shot on its stage (battleart.js). The rules are battlerules.js.
//
// Portal Skirmish shows its map of hexes (battlemap.js): the kids lay the same tiles on the table, and
// tap here where a figure went. A side can be played by the computer (skirmishai.js, easy, normal or
// hard): the screen says which real figure to move where, and the kid moves it.
//
// Starboard between two kids is only refereed: they tap what was taken. Against the robot (starboardai.js)
// the screen shows the chess board (starboardview.js): the kid taps where the pieces went.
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
import { SQUAD_JOBS, KIT_SQUADS, LOOK, JOBS, JOB_NAME, MISSIONS, SQUAD_TRAITS, SKIES, SB_RULES, SB_ACROSS, jobSign, figureCard, moveDiagram, missionPic } from './tablegames.js';
import { recipeById, squadById, printedList } from './craftrecipes.js';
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
let M = {}; // what the screen is asking: { mode, target, order, dice, tell, busy, pick and path (Starboard's board) }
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
/** A die; cls: 'tumble', 'good', 'bad'. */
const dieHtml = (n, cls = '') => `<span class="bt-die ${cls}" data-n="${n}">${PIPS[n].map((p) => `<i style="grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}"></i>`).join('')}</span>`;

// ---------- choosing the sides ----------

function freshSetup(game) {
  const me = kidById(ui.kidId);
  S = { game, sides: [side(me, KIT_SQUADS[0]), side(null, KIT_SQUADS[1])] };
  if (me?.craft?.starter?.sq && KIT_SQUADS.includes(me.craft.starter.sq)) {
    S.sides[0] = side(me, me.craft.starter.sq);
    S.sides[1].squad = KIT_SQUADS.find((q) => q !== S.sides[0].squad);
    S.sides[1].picks = firstPicks(null, S.sides[1].squad);
  }
}
const LEVELS = ['easy', 'normal', 'hard'];
const side = (kid, squad) => ({ kid: kid?.id || null, name: kid?.name || '', squad, picks: firstPicks(kid, squad) });
/** The figures a side starts with: the kid's own printed ones, or a small squad of three. */
function firstPicks(kid, squad) {
  const own = kid ? JOBS.slice(1).map((j) => SQUAD_JOBS[squad][j]).filter((r) => printedList(kid).some((m) => m.r === r)) : [];
  return own.length >= 3 ? own : ['leader', 'line', 'heavy'].map((j) => SQUAD_JOBS[squad][j]);
}
/** The pose a kid had printed last (its number), else the first. */
function poseOfKid(kid, r) {
  const m = kid && printedList(kid).filter((x) => x.r === r).pop();
  return Math.max(0, recipeById(r).poses.findIndex((p) => p[0] === m?.p));
}
const picksOf = (s) => (S.game === 'starboard' ? JOBS.map((j) => SQUAD_JOBS[s.squad][j]) : s.picks);

function setupHtml() {
  const sb = S.game === 'starboard';
  const col = (s, i) => {
    const kid = s.kid && kidById(s.kid);
    const taken = S.sides[1 - i];
    return `<section class="bt-side s${i}" style="${sideVars(i)}">
      <div class="bt-who">${state.kids.map((k) => `<button class="bt-chip${s.kid === k.id ? ' on' : ''}" data-b="who:${i}:${esc(k.id)}" ${taken.kid === k.id ? 'disabled' : ''}>${esc(k.name)}</button>`).join('')}<button class="bt-chip${!s.kid && !s.ai && s.name ? ' on' : ''}" data-b="who:${i}:">Guest</button><button class="bt-chip${s.ai ? ' on' : ''}" data-b="robot:${i}" ${taken.ai ? 'disabled' : ''}>🤖 Robot</button>${s.ai ? `<span class="bt-levels">${LEVELS.map((l) => `<button class="bt-chip${s.ai === l ? ' on' : ''}" data-b="level:${i}:${l}">${l[0].toUpperCase()}${l.slice(1)}</button>`).join('')}</span>` : ''}</div>
      <div class="bt-squads">${KIT_SQUADS.map((q) => `<button class="bt-chip${s.squad === q ? ' on' : ''}" data-b="squad:${i}:${q}"><span>${esc(squadById(q).name)}</span></button>`).join('')}</div>
      <div class="bt-pick">${JOBS.map((j) => {
    const r = SQUAD_JOBS[s.squad][j];
    const on = picksOf(s).includes(r);
    const made = kid && printedList(kid).some((m) => m.r === r);
    return `<button class="bt-fig${on ? ' on' : ''}" data-b="fig:${i}:${r}" ${sb ? 'disabled' : ''} aria-pressed="${on}">${on ? '<span class="bt-tick">✔</span>' : ''}<i class="bt-pic" style="${spriteCss(r, poseOfKid(kid, r), 1.5)}"></i><b${longName(r)}>${esc(short(r))}</b><small>${(kid && R.recordOf(kid, r).title) || JOB_NAME[j]}${made ? ' ★' : ''}</small></button>`;
  }).join('')}</div>
    </section>`;
  };
  const off = S.sides.some((s) => !s.name) ? 'Tap who is playing on each side.' : sb ? '' : notMatched();
  return `<div class="bt-setup">
    <header class="bt-top"><button class="bt-btn plain" data-b="leave:">← Back</button><b class="bt-title">${esc(NAME[S.game])}</b><span class="bt-sp"></span>${Object.keys(NAME).map((g) => `<button class="bt-chip${S.game === g ? ' on' : ''}" data-b="game:${g}">${esc(NAME[g])}</button>`).join('')}</header>
    <div class="bt-cols">${S.sides.map(col).join('<b class="bt-vs">VS</b>')}</div>
    <footer class="bt-foot"><p>${off || (sb ? `Each side brings all six pieces. Paper ones are fine.${S.sides.some((s) => s.ai) ? ' The screen says what the robot does, and you move its pieces.' : ''}` : S.sides.some((s) => s.ai) ? 'Tap the figures for both sides. The screen says what the robot does, and you move its figures.' : 'Tap the figures you bring. Paper ones are fine.')}</p>${btn('start:', 'To battle!', 'go', { off: Boolean(off) && !/extra/.test(off) })}</footer>
  </div>`;
}
/** What is wrong with the two squads, '' when they can play ("extra": allowed, with a word). */
function notMatched() {
  const [a, b] = S.sides.map((s) => s.picks);
  if (a.length < 1 || b.length < 1) return 'Each side needs a figure.';
  const d = R.mismatch(a, b);
  if (d > 1) return 'Match the sides: a hero counts as two troopers.';
  return d === 1 ? `One side has one extra${[...a, ...b].some((r) => R.weight(r) > 1) ? ' (a hero counts as two)' : ''}. Fine for a younger player!` : '';
}

function startBattle() {
  B = R.newBattle(S.game, S.sides.map((s) => {
    const kid = s.kid && kidById(s.kid);
    return { kid: s.kid, name: s.name, ai: s.ai || '', squad: s.squad, figs: JOBS.map((j) => SQUAD_JOBS[s.squad][j]).filter((r) => picksOf(s).includes(r)).map((r) => ({ r, p: poseOfKid(kid, r) })) };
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
  if (B.shot && !M.busy) goOn(); // a shot was half rolled when the screen closed
}

/** Whether the screen knows Starboard's board: a kid plays against the robot. */
const onBoard = () => B.game === 'starboard' && Boolean(B.craters);
/** The side of the kid who plays against the robot: that kid's seat is at the bottom of the board. */
const seat = () => (B.sides[0].ai ? 1 : 0);
/** Portal Skirmish shows its map, except while dice roll and at the end: then the stage. So does Starboard's board. */
const onMap = () => (onBoard() ? !M.fx && B.phase !== 'over' : B.game === 'skirmish' && !B.shot && !M.dice && !M.fx && B.phase !== 'over' && !(B.phase === 'mission' && B.built && !B.mission));

function draw() {
  if (!el || !B || !stage) return;
  think();
  const map = onMap();
  el.querySelector('.bt-play').dataset.view = map ? 'map' : 'stage';
  el.querySelector('.bt-field').innerHTML = !map ? '' : onBoard() ? starboardMap(B, seat(), [lookOf(0), lookOf(1)], boardMarks()) : battleMap(B, [lookOf(0), lookOf(1)], mapMarks());
  el.querySelector('.bt-top').innerHTML = topHtml();
  for (const s of [0, 1]) { const c = el.querySelector(`.bt-col.s${s}`); c.innerHTML = colHtml(s); c.classList.toggle('up', B.phase === 'turn' && B.side === s); c.dataset.n = String(B.figs.filter((f) => f.side === s).length > 4 ? 6 : 4); }
  el.querySelector('.bt-panel').innerHTML = panelHtml();
  el.querySelector('.bt-panel').dataset.side = B.phase === 'turn' ? String(B.side) : '';
  el.querySelector('.bt-panel').style.cssText = B.phase === 'turn' ? sideVars(B.side) : '';
  el.querySelector('.bt-play').dataset.phase = B.phase;
  el.querySelector('.bt-play').dataset.mode = M.mode || '';
  if (B.phase !== 'over' && !M.busy) {
    const up = B.turn && R.figOf(B, B.turn.f);
    const t = M.target && R.figOf(B, M.target);
    [0, 1].forEach((s) => stage.set(s, up?.side === s ? up : t?.side === s && !t.out ? t : null));
  }
  overlay();
}
/** The names under the figures on the stage, or a big word over it. */
function overlay() {
  const up = B.turn && R.figOf(B, B.turn.f);
  const t = M.target && R.figOf(B, M.target);
  const tag = (f) => (f ? `<button class="bt-name s${f.side}" style="${sideVars(f.side)}" data-b="card:${f.id}" ${M.busy || M.wait ? 'disabled' : ''}>${nameOf(f)} ⓘ</button>` : '');
  el.querySelector('.bt-over').innerHTML = B.phase === 'over' ? `<b class="bt-big winner">${B.winner === 'tie' ? 'A draw!' : `${who(B.winner)} wins!`}</b>`
    : `${M.big ? `<b class="bt-big">${M.big}</b>` : ''}${M.busy && !M.target && !up ? '' : tag(up) + tag(t)}`;
}

/** What the map shows that can be tapped, or what the robot does. */
function mapMarks() {
  if (M.busy || B.phase !== 'turn') return {};
  if (M.order) return { order: M.order };
  const pick = R.busy(B) ? [] : R.ready(B).filter((f) => f.at && B.turn?.f !== f.id).map((f) => f.id);
  if (!B.turn) return { pick };
  if (M.mode === 'job') return { put: R.jobHexes(B).map((c) => c.id) };
  if (M.mode === 'shot') return { shotAt: M.target };
  return { pick, go: R.whyNot(B, 'move') ? [] : R.reach(B).map((x) => x.id), aim: R.whyNot(B, 'shoot') ? [] : R.targets(B).map((t) => t.id) };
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
  if (M.busy || f.away) return '';
  if (f.out || B.phase !== 'turn') return '';
  if (onBoard()) return f.side === B.side && !robotUp() ? 'up' : '';
  if (B.game === 'starboard') return f.side === B.side ? (B.turn?.took ? '' : 'up') : B.turn ? 'take' : '';
  if (robotUp() || M.mode) return '';
  if (f.side === B.side) return f.done || (R.busy(B) && B.turn.f !== f.id) ? '' : 'up';
  if (B.turn && !R.whyNot(B, 'shoot') && R.targets(B).some((t) => t.id === f.id)) return 'target';
  return B.turn && B.turn.left < 1 && !f.done ? 'next' : '';
}
/** A long word in a figure's name is written smaller, so it stays on one line. */
const longName = (r) => { const n = Math.max(...short(r).split(' ').map((w) => w.length)); return n > 9 ? ' class="longer"' : n > 8 ? ' class="long"' : ''; };
function figHtml(f) {
  const can = tapFor(f);
  const up = B.turn?.f === f.id || M.pick === f.id || (onBoard() && M.order && SB.figAt(B, M.order.i) === f);
  const cls = [f.out ? 'out' : '', f.away ? 'away' : '', f.done ? 'done' : '', up ? 'up' : '', can ? `can to-${can}` : '', M.target === f.id ? 'aimed' : '', M.order && !B.turn && M.order.f === f.id ? 'up' : '', M.hurt === f.id ? 'hurt' : ''].join(' ');
  const hits = B.game === 'starboard' ? '' : `<span class="bt-hearts" aria-label="${f.max - f.hits} hits left">${Array.from({ length: f.max }, (_, i) => `<i class="${i < f.max - f.hits ? 'full' : ''}"></i>`).join('')}</span>`;
  const marks = [
    f.at ? `<i class="bt-at">${f.at}</i>` : '', f.sq != null && !(B.step === 'mine' && B.sides[f.side].ai) ? `<i class="bt-at">${SB.squareName(f.sq, seat())}</i>` : '',
    f.sparks ? '<i class="bt-spk">✦</i>' : '', B.buddy === f.id ? '<i>🤖</i>' : '',
  ].join('');
  return `<button class="bt-fig ${cls}" data-b="tap:${f.id}" data-id="${f.id}" ${can ? '' : 'disabled'}><i class="bt-pic" style="${spriteCss(f.r, f.p, 1.5)}"></i><span class="bt-marks">${marks}</span><b${longName(f.r)}>${nameOf(f)}</b>${f.out ? `<small>${B.game === 'starboard' ? 'beamed home' : 'back next round'}</small>` : f.away ? `<small>${B.game === 'starboard' ? 'got across!' : 'got away!'}</small>` : hits}</button>`;
}

// ---------- the panel under the stage: what the screen asks now ----------

const leads = () => { const [a, b] = [points(0), points(1)]; return a === b ? `It's ${a} all.` : `${who(a > b ? 0 : 1)} leads ${Math.max(a, b)} to ${Math.min(a, b)}.`; };
/** Who comes back this round. */
const backWords = () => (B.back?.length ? `Back beside the map: ${B.back.map((id) => nameOf(R.figOf(B, id))).join(', ')}.` : '');
const ask = (words, inner = '', small = '') => `<p class="bt-ask">${words}</p>${small ? `<p class="bt-small">${small}</p>` : ''}${inner}`;

/** What to tap for a job action that needs a hex. */
const JOB_TAP = { tunnel: 'Tap the hex it comes up on.', lift: 'Tap the friend the tree lifts.', door: 'Tap the hex for the other door.', fire: 'Tap a hex next to it: the fire flies that way.' };

function panelHtml() {
  if (M.dice) return diceHtml();
  if (M.busy) return ask(M.tell || '');
  if (B.phase === 'over') return overHtml();
  if (B.phase === 'mission') return missionHtml();
  if (B.phase === 'ready') return sbReadyHtml();
  if (B.phase === 'place') return sbPlaceHtml();
  if (B.phase === 'ahead') return ask('Nothing was taken for a long time, and both sides lost the same number. Whose hero is farther ahead?', `<div class="bt-row">${[0, 1].map((s) => `<button class="bt-btn side" style="${sideVars(s)}" data-b="ahead:${s}">${who(s)}</button>`).join('')}${btn('ahead:tie', 'The same')}</div>`);
  if (B.phase === 'roll') return ask(B.round === 1 ? 'All figures beside the map, on their own side?' : `Round ${B.round}! ${leads()} ${backWords()}`, `<div class="bt-row">${btn('first:', '🎲 Roll for who goes first', 'go')}</div>`, B.round > R.ROUNDS ? 'It was a tie, so one more round.' : '');
  if (B.game === 'starboard') return onBoard() ? sbBoardHtml() : sbTurnHtml();
  if (M.order) return orderHtml();
  const f = B.turn && R.figOf(B, B.turn.f);
  if (!f) return ask(`${who(B.side)}, tap the figure that goes now.`, '', B.spot == null ? '' : portalWords());
  if (M.mode === 'job') return ask(JOB_TAP[R.jobAction(f).kind] || 'Tap the hex for it.', `<div class="bt-row">${btn('back:', '← Back')}</div>`);
  if (M.mode === 'shot') return shotHtml(f);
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

/** A figure's turn: the map takes the taps for moving and shooting, the rest are buttons. */
function turnHtml(f) {
  const t = B.turn;
  const j = R.jobAction(f);
  const go = !R.whyNot(B, 'move'); const aim = !R.whyNot(B, 'shoot');
  const words = f.up && !t.acts ? `Take its ${upName(f)} off the map now.`
    : t.left < 1 ? (go ? 'It may slip away: tap a green hex, free.' : 'No actions left.')
      : !f.at ? 'Tap a green hex: it steps onto the map there.'
        : go && aim ? 'Tap a green hex to move, or a red enemy to shoot.' : go ? 'Tap a green hex to move.' : aim ? 'Tap a red enemy to shoot.' : '';
  const why = j && R.whyNot(B, 'job');
  return `<button class="bt-card" data-b="card:${f.id}">${nameOf(f)} ⓘ</button>${dots(t)}
    <p class="bt-small">${words}</p>
    ${R.missionMoves(B).map((m) => btn(`mis:${m.id}`, `✦ ${esc(m.name)}`, 'go')).join('')}
    ${j && f.at && !(why && /^Once/.test(why)) ? btn('job:', `${esc(j.name)}${why ? `<small>${esc(why)}</small>` : j.free ? '<small>free</small>' : ''}`, '', { off: Boolean(why) }) : ''}
    ${t.left < 1 && R.canOrder(B) ? btn('order:', '📣 Leader: one more!') : ''}
    ${btn('end:', 'Done', t.left < 1 ? 'go glow' : 'go')}`;
}

/** A shot before it is rolled: the numbers, worked out from the map. */
function shotHtml(f) {
  const x = R.figOf(B, M.target);
  const s = R.targets(B).find((t) => t.id === x.id);
  const n = R.gunDice(B);
  const save = R.saveNeed(f, x, s.range, s.cover, s.wall);
  const helped = save < R.saveNeed(f, x, s.range, false, s.wall);
  const why = [helped ? 'in cover' : '', s.wall ? 'shield wall' : ''].filter(Boolean).join(', ');
  return `<p class="bt-ask">${nameOf(f)} shoots ${nameOf(x)}</p>
    <p class="bt-small">${n} dice${B.turn.moved && f.job === 'heavy' ? ' (it moved: 2 fewer)' : B.turn.moved && f.job === 'line' ? ' (Charge: 1 more)' : ''}${R.lifted(B, f) ? ' (up in the tree: 1 more)' : ''}, ${s.range + 1} ${s.range ? 'hexes' : 'hex'} away.<br>Hits on <b>${orMore(R.hitNeed(f, s.range, x))}</b>.<br>It saves on <b>${orMore(save)}</b>${why ? ` (${why})` : ''}.</p>
    ${btn('fire:', '🎲 Shoot!', 'go')}${btn('back:', '← Back')}`;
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
  if (B.game !== 'skirmish' || M.busy || M.wait || M.order || B.shot) return;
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
    return;
  }
}
function orderHtml() {
  const w = orderWords(B, M.order, (f) => nameOf(f));
  return `<p class="bt-tag">🤖 ${who(B.side)}</p><p class="bt-ask">${w.words}</p>${w.small ? `<p class="bt-small">${w.small}</p>` : ''}${btn('obey:', w.go, 'go glow')}`;
}

/** Dice on the table: M.dice = { words, list: [n], need, roll: still tumbling, after (words), choice }. */
function diceHtml() {
  const d = M.dice;
  return `<div class="bt-dicebox${d.choice && d.list.length ? ' asks' : ''}">
    <p class="bt-ask">${d.words}</p>
    <div class="bt-dice${d.list.length > 6 ? ' many' : ''}">${d.list.map((n, i) => dieHtml(n, d.roll && (!d.again || d.again.includes(i)) ? 'tumble' : d.need ? (n >= (d.needs?.[i] || d.need) ? 'good' : 'bad') : '')).join('')}</div>
    <p class="bt-after">${d.roll ? '' : d.after || ''}</p>
    ${d.choice ? `<div class="bt-row">${d.choice}</div>` : ''}</div>`;
}

// ---------- the missions and the end ----------

function missionHtml() {
  if (!B.built) return ask('Build this map on the table!', `${btn('newmap:', 'Another map')}${btn('built:', 'It is built!', 'go')}`, 'Turn each tile until its hexes match. Names help: every hex has one.');
  if (!B.mission) {
    return ask('Roll for the mission!', `<div class="bt-row">${btn('mroll:', '🎲 Roll', 'go')}</div><p class="bt-small">Or pick one:</p><div class="bt-mlist">${MISSIONS.map((m, i) => `<button class="bt-chip" data-b="mpick:${i}">${missionPic(i)}${esc(m[0])}</button>`).join('')}</div>`);
  }
  const i = R.MISSION_IDS.indexOf(B.mission);
  const [name, set, win] = MISSIONS[i];
  return `<p class="bt-ask">${esc(name)}</p><p class="bt-small">${esc(set)} ${esc(win)}</p>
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
  if (B.phase !== 'turn' || M.busy || M.order) return;
  if (!SB.moves(SB.positionOf(B)).length) { toast(`${B.sides[B.side].name} can't move: the turn is skipped.`); R.sbDone(B); keep(); ended(); thinkBoard(); return; }
  if (!robotUp()) return;
  const me = run;
  M = { busy: true, tell: '🤖 The robot is thinking…' };
  setTimeout(() => {
    if (me !== run) return;
    M = { order: robotMove(B) };
    draw();
  }, 60);
}
/** The moves of the piece that was tapped that still fit the squares tapped so far. */
function options() {
  if (!M.pick) return [];
  const p = SB.positionOf(B); const i = SB.numberOf(R.figOf(B, M.pick));
  return SB.moves(p).filter((m) => { const t = SB.tapsOf(p, m); return m.i === i && (M.path || []).every((s, k) => t[k] === s); });
}
/** What can be tapped on the board now. */
function boardMarks() {
  if (B.phase === 'place') {
    const mine = B.figs.filter((f) => f.side === seat() && f.sq != null).map((f) => f.sq);
    const all = [...Array(64).keys()];
    if (B.step === 'mine') return { hide: 1 - seat(), zone: (s) => SB.isHome(s, seat()), pick: SB.toPlace(B) ? all.filter((s) => SB.isHome(s, seat())) : mine };
    return B.step === 'craters' && SB.craterTurn(B) ? { zone: SB.isMiddle, pick: all.filter((s) => SB.craterFits(B, s)) } : {};
  }
  if (M.busy || B.phase !== 'turn') return {};
  if (M.order) return { order: M.order, up: SB.figAt(B, M.order.i).sq };
  const path = M.path || [];
  const p = SB.positionOf(B);
  const pick = path.length ? [] : B.figs.filter((f) => f.side === B.side && f.sq != null).map((f) => f.sq);
  if (!M.pick) return { pick };
  const next = options().map((m) => SB.tapsOf(p, m)[path.length]).filter((s) => s != null);
  return { pick, up: R.figOf(B, M.pick).sq, path, go: next.filter((s) => p.b[s] < 0 || s === R.figOf(B, M.pick).sq), aim: next.filter((s) => p.b[s] >= 0 && s !== R.figOf(B, M.pick).sq) };
}
function choose(f) { if (M.path?.length) return; M = M.pick === f.id ? {} : { pick: f.id }; draw(); }
function tapSquare(s) {
  const on = B.figs.find((f) => f.sq === s && f.side === seat());
  if (B.phase === 'place') {
    mark();
    if (B.step === 'mine') { if (on) on.sq = null; else SB.toPlace(B).sq = s; } else {
      B.craters.push(s);
      B.craters.push(robotCrater(B, random(B.seed + B.craters.length)));
    }
    draw();
    return;
  }
  if (on && !M.path?.length) { choose(on); return; }
  M.path = [...(M.path || []), s];
  const left = options();
  if (left.length === 1 && SB.tapsOf(SB.positionOf(B), left[0]).length === M.path.length) play(left[0]); else draw();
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
    M = { busy: true, fx: true };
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
    return f ? ask(`Where is your ${nameOf(f)}?`, btn('deal:', '🎲 Pick for me'), 'Set up your pieces in your back two rows. Then tap where each one stands.')
      : ask('Is your setup right?', btn('placed:', 'Ready!', 'go glow'), 'Tap a piece to put it somewhere else.');
  }
  if (B.step === 'robot') return ask('Put the robot’s pieces like this.', btn('placed:', 'Done!', 'go glow'), 'The picture shows the board from your seat.');
  const last = B.craters.length ? `Put the robot’s crater on ${SB.squareName(B.craters.at(-1), seat())}. ` : '';
  if (SB.craterTurn(B)) return ask(`${last}Tap a square for your ${last ? 'second' : 'first'} crater.`, '', 'Craters go in the middle four rows. Nothing walks or shoots through them.');
  return ask(`${last}Who starts?`, [seat(), 1 - seat()].map((s) => `<button class="bt-btn side" style="${sideVars(s)}" data-b="sbgo:${s}">${who(s)}</button>`).join(''));
}
function sbBoardHtml() {
  if (M.order) {
    const w = moveWords(B, M.order, seat(), (f) => nameOf(f));
    return `<p class="bt-tag">🤖 ${who(B.side)}</p><p class="bt-ask">${w.words}</p>${w.small ? `<p class="bt-small">${w.small}</p>` : ''}${btn('obey:', w.go, 'go glow')}`;
  }
  const f = M.pick && R.figOf(B, M.pick);
  if (!f) return ask(`${who(B.side)}, tap the piece you move or fire.`, '', 'Blue bubble: rays can’t hit it. Red ring: a ray can hit it now.');
  if (M.path?.length) return ask('Jump again, or stop here?', `${btn('stop:', 'Stop here', 'go')}${btn('unpick:', '← Back')}`);
  const [walks, takes] = SB_RULES[f.job];
  return `<button class="bt-card" data-b="card:${f.id}">${nameOf(f)} ⓘ</button><p class="bt-small"><b>Moves:</b> ${walks}</p><p class="bt-small"><b>Takes:</b> ${takes}</p><p class="bt-small"><b>Tap a green square, or a red enemy to take it.</b></p>`;
}

// ---------- a shot, step by step ----------

/** Dice tumble, then lie still. */
async function tumble(me, d, ms = 750) {
  M.dice = { ...d, roll: true };
  sounds.dice();
  draw();
  await pause(still() ? 80 : ms);
  if (me !== run) return false;
  M.dice = { ...d, roll: false };
  draw();
  return true;
}
const orMore = (n) => (n >= 6 ? 'a 6' : `${n} or more`);
const count = (n, one, many) => (n === 1 ? `1 ${one}` : `${n || 'No'} ${many}`);

/** Goes on with the shot in B.shot from wherever it is: hit dice, a reroll, the saves, what sticks. */
async function goOn(fresh = false, again = null) {
  const me = run;
  const s = B.shot;
  if (!s) return;
  const f = R.figOf(B, s.f); const x = R.figOf(B, s.t);
  M.busy = true; M.fx = true; M.mode = null; M.target = x.id;
  if (M.dice?.choice) { delete M.dice.choice; draw(); } // answered
  stage.set(f.side, f); stage.set(x.side, x);
  if (s.stage === 'hit') {
    const d = { words: `${nameOf(f)} shoots! It hits on ${orMore(s.need)}`, list: s.dice, need: s.need, after: count(R.hitsOf(s), 'hit!', 'hits!'), again };
    if (fresh || again) { if (!(await tumble(me, d))) return; await pause(500); if (me !== run) return; }
    if (offer(d)) return;
    M.dice = { ...d }; draw();
    const hits = R.hitsOf(s);
    R.rollSaves(B); keep();
    // the misses fly past now; the hits wait for the target's saves
    const big = f.job === 'heavy';
    s.dice.forEach((n, i) => { if (n < s.need) stage.shoot(f.side, 'miss', { n: i, wait: i * 0.12, big }); });
    if (hits) stage.hold(f.side, hits, big);
    if (hits > 1 && hits === s.dice.length) { M.big = 'Full blast!'; stage.quake(); sounds.rumble(); overlay(); }
    if (!hits) sounds.fizz();
    await pause(hits ? 600 : 700);
    if (me !== run) return;
    M.big = null;
    if (hits) { toSaves(s, x); return; }
  } else if (s.saves.length && !s.rolled) { stage.hold(f.side, s.saves.length, f.job === 'heavy'); toSaves(s, x); return; }
  else if (fresh) { if (!(await tumble(me, saveDice(s, x), 900))) return; await pause(400); if (me !== run) return; }
  else if (again) { if (!(await tumble(me, { ...saveDice(s, x), again }))) return; await pause(400); if (me !== run) return; }
  if (s.stage === 'save') {
    if (s.saves.length && offer(saveDice(s, x))) return;
    const res = R.finishShot(B); keep();
    const shots = s.saves.map((n, i) => ({ how: n >= s.saveNeed ? 'save' : 'hit', i })).sort((a, b) => (a.how === 'hit') - (b.how === 'hit'));
    await stage.strike(f.side, shots.map((q) => q.how), f.job === 'heavy');
    if (me !== run) return;
    M.hurt = res.stuck ? x.id : null;
    M.big = res.home ? 'Beamed home!' : res.stuck ? count(res.stuck, 'hit sticks!', 'hits stick!') : s.saves.length ? (res.tough ? 'Tough! It shrugs it off' : "Can't touch me!") : 'Missed!';
    M.dice = null;
    M.tell = res.home ? `${nameOf(x)} is beamed home. Back next round!` : res.stuck ? `${nameOf(x)} has ${count(x.max - x.hits, 'hit', 'hits')} left.` : `${nameOf(x)} is fine.`;
    draw();
    if (!res.stuck && s.saves.length) { stage.hop(x.side); sounds.catch(); }
    if (res.home) await stage.home(x.side); else await pause(s.saves.length ? 1100 : 700);
    if (me !== run) return;
    dropped(x);
  }
  M = {};
  ended();
  keep();
  draw();
}
const saveDice = (s, x) => ({ words: `${nameOf(x)} saves on ${orMore(s.saveNeed)}`, list: s.saves, need: s.saveNeed, after: `${s.saves.length - R.missedSaves(s) || 'None'} saved` });
/** A figure that was beamed home left something behind: say where it lies. */
function dropped(x) {
  if (x.dropped) toast(x.dropped === 'buddy' ? `The robot buddy stays on ${B.buddyAt}.` : `Its Spark stays on ${B.sparks.at(-1)}.`);
  delete x.dropped;
}
/** On to the saves: a kid rolls their own, the robot's roll by themselves. */
function toSaves(s, x) { if (B.sides[x.side].ai) { s.rolled = true; goOn(true); } else askSaves(s, x); }
/** The hits hang in the air: the defender rolls the saves with a tap of their own. */
function askSaves(s, x) {
  M.dice = { words: `${count(s.saves.length, 'hit', 'hits')} coming at ${nameOf(x)}!`, list: [], choice: `<button class="bt-btn side tall" style="${sideVars(x.side)}" data-b="saves:">🎲 ${who(x.side)}, roll to save!<small>on ${orMore(s.saveNeed)}</small></button>` };
  M.busy = false; M.wait = true;
  draw();
}
/** Someone may roll again: ask. True when the shot now waits for the answer. */
function offer(d) {
  const r = R.reroll(B);
  if (r && B.sides[r.side].ai) { goOn(false, R.useReroll(B)); return true; } // the robot always takes it
  if (!r || M.kept === `${B.shot.stage}`) return false;
  M.dice = { ...d, choice: `<button class="bt-btn go" data-b="again1:">${r.kind === 'hot' ? '🔥 Hot shot: reroll all misses' : '💎 Veteran: reroll one die'}</button><button class="bt-btn" data-b="keepit:">Keep it</button>` };
  M.busy = false;
  M.wait = true; // only the two answers work now
  draw();
  return true;
}
/** A figure came to a hex: a Spark may have come home with it. */
function came(before, side) {
  if (['sparks', 'rescue'].includes(B.mission) && B.score[side] > before && B.phase !== 'over') { toast(`${B.mission === 'rescue' ? 'The buddy' : 'A Spark'} is home! Put it on the center gate, ${R.middleGates(B)[1].id}.`); sounds.find(); }
}
/** The job action of the figure up now (on a hex, when it needs one). */
async function jobDone(hex = null, marked = false) {
  const me = run;
  const f = R.figOf(B, B.turn.f);
  const j = R.jobAction(f);
  const before = B.score[f.side];
  if (!marked) mark();
  const res = R.doJob(B, hex);
  if (!res) { past.pop(); draw(); return; }
  keep();
  if (!res.hits.length) {
    sounds.whoosh();
    if (!B.sides[f.side].ai) toast({ tunnel: `Move it to ${hex}.`, dome: 'Put the dome marker next to it.', lift: `Put the tree marker next to the figure on ${hex}.`, door: `Put one door next to it and the other on ${hex}.`, run: 'Two more actions!' }[j.kind] || `Put its marker on ${hex}.`);
    M = {};
    came(before, f.side);
    ended(); keep(); draw();
    return;
  }
  M = { busy: true, fx: true, big: `${esc(res.name)}!` };
  stage.set(f.side, f); stage.set(1 - f.side, null);
  sounds.rumble(); stage.glow(f.side, '#ff922b'); stage.quake();
  draw();
  await pause(900);
  if (me !== run) return;
  const words = res.hits.map((h) => `${nameOf(R.figOf(B, h.id))}: ${h.home ? 'beamed home!' : h.stuck ? count(h.stuck, 'hit sticks', 'hits stick') : h.tough ? 'shrugs it off' : h.saves.length ? 'saved' : 'missed'}`).join(' · ');
  if (!(await tumble(me, { words: `${count(res.hits[0].dice.length, 'die', 'dice')} at each`, list: res.hits.flatMap((h) => h.dice), need: res.hits[0].need, needs: res.hits.flatMap((h) => h.dice.map(() => h.need)), after: words }))) return;
  await pause(2600);
  if (me !== run) return;
  for (const h of res.hits) dropped(R.figOf(B, h.id));
  M = {};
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
  who: (i, id) => {
    const s = S.sides[i]; const kid = id && kidById(id);
    Object.assign(s, { kid: kid?.id || null, name: kid?.name || 'Guest', ai: '', picks: kid ? firstPicks(kid, s.squad) : s.picks });
    build();
  },
  robot: (i) => { Object.assign(S.sides[i], { kid: null, name: 'Robot', ai: S.sides[i].ai || 'easy' }); build(); },
  level: (i, l) => { S.sides[i].ai = l; build(); },
  squad: (i, q) => { Object.assign(S.sides[i], { squad: q, picks: firstPicks(kidById(S.sides[i].kid), q) }); build(); },
  fig: (i, r) => { const s = S.sides[i]; s.picks = s.picks.includes(r) ? s.picks.filter((x) => x !== r) : [...s.picks, r]; build(); },
  start: () => startBattle(),
  leave: () => { leave(); },
  // the map and the mission
  newmap: () => { mark(); R.newMap(B); draw(); },
  built: () => { mark(); B.built = true; draw(); },
  mroll: async () => {
    const me = run;
    mark();
    M.busy = true;
    const n = R.rollMission(B);
    if (!(await tumble(me, { words: 'The mission is…', list: [n] }, 900))) return;
    await pause(500); if (me !== run) return;
    M = {}; keep(); draw();
  },
  mpick: (i) => { mark(); if (i === '') delete B.mission; else R.setMission(B, R.MISSION_IDS[Number(i)]); draw(); },
  mgo: () => { mark(); R.startSkirmish(B); draw(); },
  first: async () => {
    const me = run;
    mark();
    M.busy = true;
    const [a, b] = R.rollFirst(B);
    keep();
    B.phase = 'roll'; // the picture waits for the dice
    const ok = await tumble(me, { words: `${who(0)} and ${who(1)} roll`, list: [a, b], after: `${who(B.side)} goes first!${B.mission !== 'runaway' ? '' : ` The portal is on ${R.middleGates(B)[B.spot].id}!${nextWords()}`}${sky() ? `<br>${sky()[1]}! ${sky()[2]}` : ''}` }, 900);
    B.phase = 'turn';
    if (!ok) return;
    await pause(sky() || B.nextSpot != null ? 3200 : 1100); if (me !== run) return; // a tap goes on sooner
    M = {}; keep(); music(); draw();
  },
  // a figure's turn
  tap: (id) => {
    const f = R.figOf(B, id);
    const can = f && tapFor(f);
    if (can === 'up' && onBoard()) { choose(f); return; }
    if (can === 'up') { mark(); if (B.game === 'starboard') R.sbPick(B, id); else R.pick(B, id); M = {}; }
    if (can === 'next') { mark(); R.endTurn(B); M = {}; if (B.phase === 'turn') R.pick(B, id); }
    if (can === 'target') { M = { mode: 'shot', target: id }; }
    if (can === 'take') sbTook(f);
    draw();
  },
  hex: (id) => {
    if (M.order || B.phase !== 'turn') return;
    if (M.mode === 'job') { jobDone(id); return; }
    const on = R.standsOn(B, id);
    if (on) { does.tap(on.id); return; }
    if (!B.turn || M.mode || !R.reach(B).some((x) => x.id === id)) return;
    mark(); walkTo(id); M = {}; ended(); draw();
  },
  job: () => {
    const j = R.jobAction(R.figOf(B, B.turn.f));
    if (j.hex) { M = { mode: 'job' }; draw(); return; }
    jobDone();
  },
  // the robot's order is done on the table
  obey: () => {
    const s = M.order;
    if (onBoard()) { play(s); return; }
    M = {};
    mark();
    if (!B.turn) R.pick(B, s.f);
    if (s.do === 'fire') { R.fire(B, s.at); goOn(true); return; }
    if (s.do === 'job') { jobDone(s.hex || null, true); return; }
    if (s.do === 'move') walkTo(s.to); else doStep(B, s);
    if (s.do === 'mission') sounds.find();
    ended(); draw();
  },
  order: () => { mark(); R.giveOrder(B); stage.glow(B.side, '#ffd43b'); sounds.chime(); draw(); },
  mis: (id) => { mark(); const s = B.side; R.doMission(B, id); M = {}; sounds.find(); stage.glow(s, '#ffd43b'); ended(); draw(); },
  back: () => { M = {}; draw(); },
  fire: () => { mark(); R.fire(B, M.target); M.kept = null; goOn(true); },
  saves: () => { M.wait = false; B.shot.rolled = true; goOn(true); },
  again1: () => { const again = R.useReroll(B); M.wait = false; M.kept = null; goOn(false, again); },
  keepit: () => { M.wait = false; M.kept = B.shot.stage; goOn(); },
  end: () => { mark(); R.endTurn(B); M = {}; ended(); draw(); },
  // Starboard
  sbgo: (s) => { mark(); R.startStarboard(B, Number(s)); music(); draw(); },
  ahead: (s) => { mark(); R.sbAhead(B, s === 'tie' ? s : Number(s)); ended(); draw(); },
  sq: (s) => tapSquare(Number(s)),
  stop: () => play(options().find((m) => SB.tapsOf(SB.positionOf(B), m).length === M.path.length)),
  unpick: () => { M = {}; draw(); },
  deal: () => { mark(); const at = randomSetup(seat(), random(B.seed + past.length)); B.figs.filter((f) => f.side === seat()).forEach((f) => { f.sq = at[SB.numberOf(f) % 6]; }); draw(); },
  placed: () => { mark(); B.step = B.step === 'mine' ? 'robot' : 'craters'; draw(); },
  far: () => { mark(); R.sbAcross(B); sounds.fanfare(); stage.glow(B.side, '#ffd43b'); ended(); draw(); },
  sbdone: () => { mark(); R.sbDone(B); M = {}; ended(); draw(); },
  // over the screen
  card: (id) => { const f = R.figOf(B, id); const sq = B.sides[f.side].squad; openSheet(`${B.game === 'starboard' ? `<div class="bt-sb">${moveDiagram(f.job)}<div><p class="bt-ask">${nameOf(f)}</p>${SB_RULES[f.job].map((t) => `<p class="bt-small">${t}</p>`).join('')}</div></div>` : figureCard(sq, f.job)}<div class="bt-row">${btn('close:', 'OK', 'go')}</div>`); },
  mission: () => { const m = MISSIONS[R.MISSION_IDS.indexOf(B.mission)]; openSheet(`<p class="bt-ask">${esc(m[0])}</p><p class="bt-small">${esc(m[1])} ${esc(m[2])}</p>${sky() ? `<p class="bt-small"><b>${sky()[1]}:</b> ${sky()[2]}</p>` : ''}${KIT_SQUADS.filter((q) => B.sides.some((s) => s.squad === q)).map((q) => `<p class="bt-small"><b>${esc(squadById(q).name)}, ${esc(SQUAD_TRAITS[q][0])}:</b> ${esc(SQUAD_TRAITS[q][1])}</p>`).join('')}<div class="bt-row">${btn('close:', 'OK', 'go')}</div>`); },
  menu: () => openSheet(`<p class="bt-ask">${esc(NAME[B.game])}</p><div class="bt-menu">${btn('close:', 'Back to the battle', 'go')}${btn('music:', musicOn() ? '♪ Music: on' : '♪ Music: off')}${btn('leave:', 'Pause and leave')}${btn('quit:', 'End this battle')}</div><p class="bt-small">A paused battle waits here for you.</p>`),
  music: () => { try { localStorage.setItem(`${KEY}.music`, musicOn() ? 'off' : 'on'); } catch { /* as it was */ } music(); does.menu(); },
  quit: () => openSheet(`<p class="bt-ask">End this battle for good?</p><p class="bt-small">Nobody wins and nothing is kept.</p><div class="bt-row">${btn('close:', 'Keep playing', 'go')}${btn('quit2:', 'End it')}</div>`),
  quit2: () => { B = null; past = []; M = {}; keep(); build(); },
  close: () => closeSheet(),
  undo: () => { if (!past.length || M.busy) return; B = JSON.parse(past.pop()); M = {}; stage.calm(); keep(); draw(); if (B.shot) goOn(); },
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

function onTapped(e) {
  const b = e.target.closest('[data-b]');
  if (M.busy && !b) { hurry?.(); return; }
  if (!b) { if (e.target.classList.contains('bt-sheet')) closeSheet(); return; }
  e.stopPropagation();
  if (b.disabled) return;
  const [what, ...args] = b.dataset.b.split(':');
  if (M.busy && !['menu', 'close', 'leave', 'music', 'quit', 'quit2'].includes(what)) return;
  if (M.wait && !['again1', 'keepit', 'saves', 'menu', 'close', 'leave', 'music', 'quit', 'quit2', 'undo'].includes(what)) return;
  if (!/^(fire|again1|mroll|first|saves)$/.test(what)) sounds.tap();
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
