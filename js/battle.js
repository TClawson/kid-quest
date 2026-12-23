// The battle screen: the tabletop games' referee on the buddy station (or any big screen). The kids
// play with the real figures on the real table; here they tap pictures. The screen rolls the dice
// with every perk counted, keeps the hits, the rounds, whose turn it is, the mission and the score,
// and shows each shot on its stage (battleart.js). The rules are battlerules.js.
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
import { SQUAD_JOBS, KIT_SQUADS, LOOK, JOBS, JOB_NAME, MISSIONS, SQUAD_TRAITS, SB_RULES, jobSign, figureCard, moveDiagram, missionPic, actionPic } from './tablegames.js';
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
let S = null; // the choosing before a battle: { game, sides: [{ kid, name, squad, picks: [recipe ids] }] }
let M = {}; // what the screen is asking: { mode, target, range, picks, dice, say, busy }
let el = null; // the live section
let stage = null;
let run = 0; // a number per opening, so an effect that ends late does nothing to a later screen

// ---------- keeping the battle ----------

function load() {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) || 'null');
    if ((b?.v === 2 || (b?.v === 1 && b.game === 'starboard')) && b.figs?.every((f) => recipeById(f.r) && f.job)) return b;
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
      <div class="bt-who">${state.kids.map((k) => `<button class="bt-chip${s.kid === k.id ? ' on' : ''}" data-b="who:${i}:${esc(k.id)}" ${taken.kid === k.id ? 'disabled' : ''}>${esc(k.name)}</button>`).join('')}<button class="bt-chip${!s.kid && s.name ? ' on' : ''}" data-b="who:${i}:">Guest</button></div>
      <div class="bt-squads">${KIT_SQUADS.map((q) => `<button class="bt-chip${s.squad === q ? ' on' : ''}" data-b="squad:${i}:${q}">${esc(squadById(q).name)}</button>`).join('')}</div>
      <div class="bt-pick">${JOBS.map((j) => {
    const r = SQUAD_JOBS[s.squad][j];
    const on = picksOf(s).includes(r);
    const made = kid && printedList(kid).some((m) => m.r === r);
    return `<button class="bt-fig${on ? ' on' : ''}" data-b="fig:${i}:${r}" ${sb ? 'disabled' : ''} aria-pressed="${on}">${on ? '<span class="bt-tick">✔</span>' : ''}<i class="bt-pic" style="${spriteCss(r, poseOfKid(kid, r), 1.5)}"></i><b>${esc(short(r))}</b><small>${(kid && R.recordOf(kid, r).title) || JOB_NAME[j]}${made ? ' ★' : ''}</small></button>`;
  }).join('')}</div>
    </section>`;
  };
  const off = S.sides.some((s) => !s.name) ? 'Tap who is playing on each side.' : sb ? '' : notMatched();
  return `<div class="bt-setup">
    <header class="bt-top"><button class="bt-btn plain" data-b="leave:">← Back</button><b class="bt-title">${esc(NAME[S.game])}</b><span class="bt-sp"></span>${Object.keys(NAME).map((g) => `<button class="bt-chip${S.game === g ? ' on' : ''}" data-b="game:${g}">${esc(NAME[g])}</button>`).join('')}</header>
    <div class="bt-cols">${S.sides.map(col).join('<b class="bt-vs">VS</b>')}</div>
    <footer class="bt-foot"><p>${off || (sb ? 'Each side brings all six pieces. Paper ones are fine.' : 'Tap the figures you bring. Paper ones are fine.')}</p>${btn('start:', 'To battle!', 'go', { off: Boolean(off) && !/extra/.test(off) })}</footer>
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
    return { kid: s.kid, name: s.name, squad: s.squad, figs: JOBS.map((j) => SQUAD_JOBS[s.squad][j]).filter((r) => picksOf(s).includes(r)).map((r) => ({ r, p: poseOfKid(kid, r) })) };
  }), (Math.random() * 2 ** 31) | 0);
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
      <main class="bt-mid"><div class="bt-stage"><canvas aria-hidden="true"></canvas><div class="bt-over"></div></div><div class="bt-panel"></div></main>
      <div class="bt-col s1" style="${sideVars(1)}"></div>
      <div class="bt-sheet" hidden></div>
    </div>`;
  stage = makeStage(el.querySelector('canvas'), { squads: B.sides.map((s) => s.squad), sound: (n) => sounds[n]?.(), still: still() });
  if (B.phase === 'over') ended();
  draw();
  if (B.shot && !M.busy) goOn(); // a shot was half rolled when the screen closed
}

function draw() {
  if (!el || !B || !stage) return;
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

function topHtml() {
  const sb = B.game === 'starboard';
  const m = B.mission && MISSIONS[R.MISSION_IDS.indexOf(B.mission)];
  const rounds = Math.max(R.ROUNDS, B.round);
  const mid = sb ? `<b class="bt-round">Turn ${(B.moves || 0) + 1}</b>${B.quiet >= 10 ? `<span class="bt-chip">Nothing taken for ${B.quiet} of ${R.QUIET_TURNS} turns</span>` : ''}`
    : `<b class="bt-round">Round ${B.round}</b><span class="bt-dots" aria-label="Round ${B.round} of ${rounds}">${Array.from({ length: rounds }, (_, i) => `<i class="${i + 1 < B.round ? 'past' : i + 1 === B.round ? 'on' : ''}"></i>`).join('')}</span>${m ? `<button class="bt-chip bt-mis" data-b="mission:">${missionPic(R.MISSION_IDS.indexOf(B.mission))}${esc(m[0])}: first to ${R.GOALS[B.mission]}</button>` : ''}`;
  return `<button class="bt-btn plain" data-b="menu:" aria-label="Menu">☰</button>${mid}<span class="bt-sp"></span>
    ${B.phase === 'mission' ? '' : `<span class="bt-score">${scoreHtml(0)}<i>:</i>${scoreHtml(1)}</span>`}
    <span class="bt-sp"></span><button class="bt-btn plain" data-b="undo:" ${past.length && !M.busy ? '' : 'disabled'}>↶ Undo</button>`;
}
const points = (s) => (B.game === 'starboard' ? R.beamed(B, 1 - s) : B.score[s]);
const scoreHtml = (s) => `<b class="s${s}" style="${sideVars(s)}"><small>${who(s)}</small>${points(s)}</b>`;

function colHtml(s) {
  const list = B.figs.filter((f) => f.side === s);
  return `<h3>${who(s)}</h3><div class="bt-figs">${list.map((f) => figHtml(f)).join('')}</div>`;
}
/** Whether a tap on a figure means something now, and what. */
function tapFor(f) {
  if (M.busy || f.away) return '';
  if (M.mode === 'many') return f.out || M.not?.includes(f.id) || (M.only != null && f.side !== M.only) ? '' : 'many';
  if (f.out || B.phase !== 'turn') return '';
  if (B.game === 'starboard') return f.side === B.side ? (B.turn?.took ? '' : 'up') : B.turn ? 'take' : '';
  if (f.side === B.side) return f.done || (R.busy(B) && B.turn.f !== f.id) ? '' : 'up';
  if (B.turn && !R.whyNot(B, 'shoot')) return 'target';
  return B.turn && B.turn.left < 1 && !f.done ? 'next' : '';
}
function figHtml(f) {
  const can = tapFor(f);
  const up = B.turn?.f === f.id;
  const cls = [f.out ? 'out' : '', f.away ? 'away' : '', f.done ? 'done' : '', up ? 'up' : '', can ? `can to-${can}` : '', M.target === f.id ? 'aimed' : '', M.picks?.includes(f.id) ? 'picked' : '', M.hurt === f.id ? 'hurt' : ''].join(' ');
  const hits = B.game === 'starboard' ? '' : `<span class="bt-hearts" aria-label="${f.max - f.hits} hits left">${Array.from({ length: f.max }, (_, i) => `<i class="${i < f.max - f.hits ? 'full' : ''}"></i>`).join('')}</span>`;
  const marks = [
    f.rattled ? `<i class="bt-rat${f.rattled >= 2 ? ' two' : ''}" title="Rattled">⚡${f.rattled > 1 ? f.rattled : ''}</i>` : '',
    f.up ? '<i title="Up now">🧱</i>' : '',
    f.sparks ? `<i class="bt-spk">✦${f.sparks > 1 ? f.sparks : ''}</i>` : '', B.buddy === f.id ? '<i>🤖</i>' : '', f.rank ? '<i title="Ranked up">⭐</i>' : '',
  ].join('');
  return `<button class="bt-fig ${cls}" data-b="tap:${f.id}" data-id="${f.id}" ${can ? '' : 'disabled'}><i class="bt-pic" style="${spriteCss(f.r, f.p, 1.5)}"></i><span class="bt-marks">${marks}</span><b${short(f.r).split(' ').some((w) => w.length > 9) ? ' class="long"' : ''}>${nameOf(f)}</b>${f.out ? `<small>${B.game === 'starboard' ? 'beamed home' : 'back next round'}</small>` : f.away ? '<small>got away!</small>' : hits}</button>`;
}

// ---------- the panel under the stage: what the screen asks now ----------

const leads = () => { const [a, b] = [points(0), points(1)]; return a === b ? `It's ${a} all.` : `${who(a > b ? 0 : 1)} leads ${Math.max(a, b)} to ${Math.min(a, b)}.`; };
/** Who comes back this round. */
const backWords = () => (B.back?.length ? `Back on their own edge: ${B.back.map((id) => nameOf(R.figOf(B, id))).join(', ')}.` : '');
const ask = (words, inner = '', small = '') => `<p class="bt-ask">${words}</p>${small ? `<p class="bt-small">${small}</p>` : ''}${inner}`;

function panelHtml() {
  if (M.dice) return diceHtml();
  if (M.busy) return ask(M.tell || '');
  if (B.phase === 'over') return overHtml();
  if (B.phase === 'mission') return missionHtml();
  if (B.phase === 'ready') return sbReadyHtml();
  if (B.phase === 'roll') return ask(B.round === 1 ? 'Everybody on their own edge of the table?' : `Round ${B.round}! ${leads()} ${backWords()}`, `<div class="bt-row">${btn('first:', '🎲 Roll for who goes first', 'go')}</div>`, B.round > R.ROUNDS ? 'It was a tie, so one more round.' : '');
  if (B.phase === 'portal') return ask('Who has more figures close to the portal?', `<div class="bt-row">${[0, 1].map((s) => `<button class="bt-btn side" style="${sideVars(s)}" data-b="held:${s}">${who(s)}</button>`).join('')}${btn('held:', 'Nobody')}</div>`, 'Close means within Short on the range stick. A hero counts as two.');
  if (M.mode === 'many') return ask(M.words, `<div class="bt-row">${btn('manyok:', M.picks.length ? `That's all: ${M.picks.length}` : M.none || 'Nobody', 'go')}</div>`, M.small || '');
  if (B.game === 'starboard') return sbTurnHtml();
  const f = B.turn && R.figOf(B, B.turn.f);
  if (!f) return ask(`${who(B.side)}, tap the figure that goes now.`, '', B.spot == null ? '' : `The portal is on the ${R.SPOTS[B.spot]} this round.`.replace('on the middle', 'in the middle'));
  if (M.mode === 'range') return rangeHtml(f);
  if (M.mode === 'target') return ask('Tap who it shoots at.', `<div class="bt-row">${btn('back:', '← Back')}</div>`, 'Range stick from the gun to the target. Through a wall? No shot.');
  if (M.mode === 'beacon') return ask('Which beacon is it touching?', `<div class="bt-row">${B.beacons.map((s, i) => `<button class="bt-btn" data-b="beacon:${i}" ${s === null ? '' : `style="${sideVars(s)};background:var(--sql)"`}>${['Left', 'Middle', 'Right'][i]}</button>`).join('')}${btn('back:', '← Back')}</div>`);
  return turnHtml(f);
}

function turnHtml(f) {
  const t = B.turn;
  const j = R.jobAction(f);
  const one = (what, i, name) => {
    const why = R.whyNot(B, what === 'target' ? 'shoot' : what);
    return `<button class="bt-act" data-b="act:${what}" ${why ? 'disabled' : ''}>${actionPic(i)}<b>${esc(name)}</b>${why && t.left > 0 ? `<small>${esc(why)}</small>` : ''}</button>`;
  };
  const free = [
    ...(t.left < 1 && R.canOrder(B) ? [btn('order:', '📣 Leader says: one more!')] : []),
    ...(B.beacons && !R.whyNot(B, 'beacon') ? [btn('act:beacon', '🗼 Turn a beacon')] : []),
    ...R.missionMoves(B).map((m) => btn(`mis:${m.id}`, `✦ ${esc(m.name)}`)),
  ];
  const note = f.up && !t.acts ? `${esc(f.up)}: take it off the table now.` : f.rattled >= 2 && !t.acts ? 'Rattled twice: only one action.' : `${t.left} ${t.left === 1 ? 'action' : 'actions'} left`;
  return `<div class="bt-acts">${one('move', 0, 'Move')}${one('target', 1, 'Shoot')}${one('aim', 2, 'Aim')}${j ? one('job', 3, j.name) : ''}</div>
    <div class="bt-row bt-under"><span class="bt-left" aria-label="${t.left} actions left">${Array.from({ length: Math.max(t.left + t.acts, 1) }, (_, i) => `<i class="${i < t.left ? 'on' : ''}"></i>`).join('')}</span>${note ? `<span class="bt-note">${note}</span>` : ''}${free.join('')}<span class="bt-sp"></span>${btn('end:', 'Done', t.left < 1 ? 'go glow' : 'go')}</div>`;
}

function rangeHtml(f) {
  const reach = R.reachOf(f);
  const x = R.figOf(B, M.target);
  const n = R.gunDice(B);
  const row = R.RANGES.map((name, i) => `<button class="bt-rng r${i}${M.range === i ? ' on' : ''}" data-b="range:${i}" ${i > reach ? 'disabled' : ''}><b>${name}</b><small>${i > reach ? 'too far' : `hits on ${orMore(R.hitNeed(f, i, x))}`}</small></button>`).join('');
  const need = (c) => R.saveNeed(f, x, M.range, c, B.turn.aimed);
  const save = (c) => `it saves on ${orMore(need(c))}`;
  return `<div class="bt-rngs">${row}</div>
    ${M.range == null ? '<p class="bt-ask">What does the stick say?</p>' : need(false) === need(true) ? `<div class="bt-row"><button class="bt-btn go tall" data-b="fire:0">🎲 Shoot!<small>${save(false)}, cover or not</small></button></div>` : `<div class="bt-row"><button class="bt-btn go tall" data-b="fire:0">🎲 Clear shot<small>${save(false)}</small></button><button class="bt-btn go tall" data-b="fire:1">🎲 It's in cover<small>${save(true)}</small></button></div>`}
    <div class="bt-row bt-under"><span class="bt-note">${n} ${n === 1 ? 'die' : 'dice'}${B.turn.aimed ? ', one for aiming' : ''}${B.turn.moved && f.job === 'heavy' ? ' · it moved: two fewer' : ''}</span><span class="bt-sp"></span>${btn('back:', '← Back')}</div>`;
}

/** Dice on the table: M.dice = { words, list: [n], need, roll: still tumbling, after (words), choice }. */
function diceHtml() {
  const d = M.dice;
  return `<div class="bt-dicebox">
    <p class="bt-ask">${d.words}</p>
    <div class="bt-dice">${d.list.map((n, i) => dieHtml(n, d.roll && (!d.again || d.again.includes(i)) ? 'tumble' : d.need ? (n >= d.need ? 'good' : 'bad') : '')).join('')}</div>
    <p class="bt-after">${d.roll ? '' : d.after || ''}</p>
    ${d.choice ? `<div class="bt-row">${d.choice}</div>` : ''}</div>`;
}

// ---------- the missions and the end ----------

function missionHtml() {
  if (!B.mission) {
    return ask('Roll for the mission!', `<div class="bt-row">${btn('mroll:', '🎲 Roll', 'go')}</div><p class="bt-small">Or pick one:</p><div class="bt-mlist">${MISSIONS.map((m, i) => `<button class="bt-chip" data-b="mpick:${i}">${missionPic(i)}${esc(m[0])}</button>`).join('')}</div>`);
  }
  const i = R.MISSION_IDS.indexOf(B.mission);
  const [name, set, win] = MISSIONS[i];
  return `<div class="bt-mission">${missionPic(i)}<div><p class="bt-ask">${esc(name)}</p><p class="bt-small">${esc(set)} ${esc(win)}</p></div></div>
    <div class="bt-row">${btn('mpick:', 'Another one')}${btn('mgo:', 'The table is ready!', 'go')}</div>`;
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
  const [moves, takes] = SB_RULES[f.job].map((t) => t.replace(/<i class="tg-try">.*?<\/i>/g, ''));
  return `<div class="bt-sb">${moveDiagram(f.job)}<div><p class="bt-small"><b>${jobSign(f.job)} ${JOB_NAME[f.job]}.</b> ${moves}${f.rank ? ' <b>Ranked up:</b> also 1 square any way.' : ''}</p><p class="bt-small">${takes}</p>
    <p class="bt-ask">Took a piece? Tap it.</p></div></div>
    <div class="bt-row bt-under">${f.rank ? '' : btn('far:', f.job === 'hero' ? '🚀 On their back row!' : '⭐ On the far row: rank up')}<span class="bt-sp"></span>${btn('sbdone:', 'Turn done', 'go')}</div>`;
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
  M.busy = true; M.mode = null; M.target = x.id;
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
    if (hits) { askSaves(s, x); return; }
  } else if (s.saves.length && !s.rolled) { stage.hold(f.side, s.saves.length, f.job === 'heavy'); askSaves(s, x); return; }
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
    M.tell = res.home ? `${nameOf(x)} is beamed home. Back next round!` : res.stuck ? `${nameOf(x)} has ${count(x.max - x.hits, 'hit', 'hits')} left, and is Rattled.` : `${nameOf(x)} is fine, but Rattled.`;
    draw();
    if (!res.stuck && s.saves.length) { stage.hop(x.side); sounds.catch(); }
    if (res.home) await stage.home(x.side); else await pause(s.saves.length ? 1100 : 700);
    if (me !== run) return;
    if (x.dropped) { toast(x.dropped === 'buddy' ? 'The robot buddy stays where it stood.' : `Leave ${x.dropped === 1 ? 'its Spark' : 'its Sparks'} where it stood.`); delete x.dropped; }
  }
  M = {};
  askSplash();
  ended();
  keep();
  draw();
}
const saveDice = (s, x) => ({ words: `${nameOf(x)} saves on ${orMore(s.saveNeed)}`, list: s.saves, need: s.saveNeed, after: `${s.saves.length - R.missedSaves(s) || 'None'} saved` });
/** The hits hang in the air: the defender rolls the saves with a tap of their own. */
function askSaves(s, x) {
  M.dice = { words: `${count(s.saves.length, 'hit', 'hits')} coming at ${nameOf(x)}!`, list: [], choice: `<button class="bt-btn side tall" style="${sideVars(x.side)}" data-b="saves:">🎲 ${who(x.side)}, roll to save!<small>on ${orMore(s.saveNeed)}</small></button>` };
  M.busy = false; M.wait = true;
  draw();
}
/** Someone may roll again: ask. True when the shot now waits for the answer. */
function offer(d) {
  const r = R.reroll(B);
  if (!r || M.kept === `${B.shot.stage}`) return false;
  M.dice = { ...d, choice: `<button class="bt-btn go" data-b="again1:">${r.kind === 'hot' ? '🔥 Hot shot: reroll all misses' : '💎 Veteran: reroll one die'}</button><button class="bt-btn" data-b="keepit:">Keep it</button>` };
  M.busy = false;
  M.wait = true; // only the two answers work now
  draw();
  return true;
}
/** A Heavy's shot is done: who else stood close? */
function askSplash() {
  if (B.shot?.stage !== 'done') return;
  M = { mode: 'many', then: 'splash', picks: [], not: [B.shot.t], target: B.shot.t, words: 'Splash! Tap everyone closer to the target than the 4 cm mark on the stick.', small: 'Each one gets a Rattled marker.' };
}

/** A job action that reaches several figures: ask who, then do it. */
function askJob(f) {
  const j = R.jobAction(f);
  if (j.kind === 'raise') { mark(); R.doJob(B); stage.glow(f.side, '#74c0fc'); toast(`${j.name}: put its marker on the table.`); return; }
  M = { mode: 'many', then: 'job', picks: [], not: [f.id], only: j.kind === 'rally' ? f.side : j.enemies ? 1 - f.side : null, small: j.kind === 'rally' ? 'They drop their Rattled markers.' : j.words };
  M.words = j.kind === 'rally' ? 'Tap every friend within Short.' : j.enemies ? 'Tap every enemy within Short.' : j.kind === 'quake' ? 'Tap every figure within Short.' : 'Tap every figure it touches.';
  if (j.kind === 'rally') M.not = [];
}
async function jobDone(ids) {
  const me = run;
  const f = R.figOf(B, B.turn.f);
  const kind = R.jobAction(f).kind;
  mark();
  const res = R.doJob(B, ids);
  M = { busy: true, big: `${esc(res.name)}!` };
  if (kind === 'rally') { sounds.chime(); stage.glow(f.side, '#ffd43b'); } else { sounds.rumble(); stage.glow(f.side, '#ff922b'); }
  draw();
  await pause(900);
  if (me !== run) return;
  if (res.hits.length) {
    const words = res.hits.map((h) => `${nameOf(R.figOf(B, h.id))}: ${h.home ? 'beamed home!' : h.stuck ? 'a hit sticks' : h.tough ? 'shrugs it off' : h.save ? 'saved' : 'missed'}`).join(' · ');
    if (!(await tumble(me, { words: 'A die at each', list: res.hits.map((h) => h.die), need: res.hits[0].need, after: words }))) return;
    await pause(2200);
    if (me !== run) return;
  }
  M = {};
  ended(); keep(); draw();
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
    Object.assign(s, { kid: kid?.id || null, name: kid?.name || 'Guest', picks: kid ? firstPicks(kid, s.squad) : s.picks });
    build();
  },
  squad: (i, q) => { Object.assign(S.sides[i], { squad: q, picks: firstPicks(kidById(S.sides[i].kid), q) }); build(); },
  fig: (i, r) => { const s = S.sides[i]; s.picks = s.picks.includes(r) ? s.picks.filter((x) => x !== r) : [...s.picks, r]; build(); },
  start: () => startBattle(),
  leave: () => { leave(); },
  // the mission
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
    const ok = await tumble(me, { words: `${who(0)} and ${who(1)} roll`, list: [a, b], after: `${who(B.side)} goes first!${B.spot == null ? '' : ` The portal jumps to the ${R.SPOTS[B.spot]}!`}` }, 900);
    B.phase = 'turn';
    if (!ok) return;
    await pause(1100); if (me !== run) return;
    M = {}; keep(); music(); draw();
  },
  held: (s) => { mark(); R.portalHeld(B, s === '' ? null : Number(s)); ended(); draw(); },
  // a figure's turn
  tap: (id) => {
    const f = R.figOf(B, id);
    const can = f && tapFor(f);
    if (can === 'many') { M.picks = M.picks.includes(id) ? M.picks.filter((x) => x !== id) : [...M.picks, id]; }
    if (can === 'up') { mark(); if (B.game === 'starboard') R.sbPick(B, id); else R.pick(B, id); M = {}; }
    if (can === 'next') { mark(); R.endTurn(B); M = {}; if (B.phase === 'turn') R.pick(B, id); }
    if (can === 'target') { M = { mode: 'range', target: id, range: null }; }
    if (can === 'take') sbTook(f);
    draw();
  },
  act: (what) => {
    const f = R.figOf(B, B.turn.f);
    if (what === 'target' || what === 'beacon') { M = { mode: what }; draw(); return; }
    if (what === 'job') { askJob(f); draw(); return; }
    mark(); R.act(B, what); M = {};
    if (what === 'move') sounds.whoosh();
    if (what === 'aim') { sounds.lock(); stage.glow(f.side, '#ff6b6b'); }
    draw();
  },
  order: () => { mark(); R.giveOrder(B); stage.glow(B.side, '#ffd43b'); sounds.chime(); draw(); },
  mis: (id) => { mark(); const s = B.side; R.doMission(B, id); M = {}; sounds.find(); stage.glow(s, '#ffd43b'); ended(); draw(); },
  beacon: (i) => { mark(); R.turnBeacon(B, Number(i)); M = {}; sounds.clang(); draw(); },
  back: () => { M = {}; draw(); },
  range: (i) => { M.range = Number(i); draw(); },
  fire: (cover) => { mark(); R.fire(B, M.target, M.range, cover === '1'); M.kept = null; goOn(true); },
  saves: () => { M.wait = false; B.shot.rolled = true; goOn(true); },
  again1: () => { const again = R.useReroll(B); M.wait = false; M.kept = null; goOn(false, again); },
  keepit: () => { M.wait = false; M.kept = B.shot.stage; goOn(); },
  manyok: () => {
    const { then, picks } = M;
    if (then === 'job') { jobDone(picks); return; }
    mark(); R.splash(B, picks); M = {}; draw();
  },
  end: () => { mark(); R.endTurn(B); M = {}; ended(); draw(); },
  // Starboard
  sbgo: (s) => { mark(); R.startStarboard(B, Number(s)); music(); draw(); },
  far: () => { mark(); R.sbFarRow(B); sounds.fanfare(); stage.glow(B.side, '#ffd43b'); ended(); draw(); },
  sbdone: () => { mark(); R.sbDone(B); M = {}; ended(); draw(); },
  // over the screen
  card: (id) => { const f = R.figOf(B, id); const sq = B.sides[f.side].squad; openSheet(`${figureCard(sq, f.job)}<div class="bt-row">${btn('close:', 'OK', 'go')}</div>`); },
  mission: () => { const m = MISSIONS[R.MISSION_IDS.indexOf(B.mission)]; openSheet(`<p class="bt-ask">${esc(m[0])}</p><p class="bt-small">${esc(m[1])} ${esc(m[2])}</p>${KIT_SQUADS.filter((q) => B.sides.some((s) => s.squad === q)).map((q) => `<p class="bt-small"><b>${esc(squadById(q).name)}, ${esc(SQUAD_TRAITS[q][0])}:</b> ${esc(SQUAD_TRAITS[q][1])}</p>`).join('')}<div class="bt-row">${btn('close:', 'OK', 'go')}</div>`); },
  menu: () => openSheet(`<p class="bt-ask">${esc(NAME[B.game])}</p><div class="bt-menu">${btn('close:', 'Back to the battle', 'go')}${btn('music:', musicOn() ? '♪ Music: on' : '♪ Music: off')}${btn('leave:', 'Pause and leave')}${btn('quit:', 'End this battle')}</div><p class="bt-small">A paused battle waits here for you.</p>`),
  music: () => { try { localStorage.setItem(`${KEY}.music`, musicOn() ? 'off' : 'on'); } catch { /* as it was */ } music(); does.menu(); },
  quit: () => openSheet(`<p class="bt-ask">End this battle for good?</p><p class="bt-small">Nobody wins and nothing is kept.</p><div class="bt-row">${btn('close:', 'Keep playing', 'go')}${btn('quit2:', 'End it')}</div>`),
  quit2: () => { B = null; past = []; M = {}; keep(); build(); },
  close: () => closeSheet(),
  undo: () => { if (!past.length || M.busy) return; B = JSON.parse(past.pop()); M = {}; stage.calm(); keep(); draw(); if (B.shot) { if (B.shot.stage === 'done') { askSplash(); draw(); } else goOn(); } },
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

const WORLD_SONG = { rangers: 'bg-space', ember: 'bg-volcano', tide: 'bg-fjord' };
const musicOn = () => { try { return (localStorage.getItem(`${KEY}.music`) || (state.settings.music === false ? 'off' : 'on')) === 'on'; } catch { return true; } };
/** The song for the battle now: the world of the side that went first this round; '' for quiet (app.js syncMusic). */
export function battleSong() {
  if (!B || !musicOn() || ['mission', 'ready', 'over'].includes(B.phase)) return '';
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
  if (B?.shot?.stage === 'done') askSplash();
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
