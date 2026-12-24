// Lets the computer players (js/skirmishai.js) play Portal Skirmish against each other, to find balance
// problems and to see that the game keeps moving. Uses the battle screen's own rules.
// Run: node scripts/skirmish-sim.mjs [games per line] [part]   (part: levels, missions, squads, units, stand)
import * as R from '../js/battlerules.js';
import { nextStep, doStep, LEVELS } from '../js/skirmishai.js';
import { SQUAD_JOBS, KIT_SQUADS, JOBS } from '../js/tablegames.js';

const T = JOBS.slice(1);
const T3 = ['leader', 'line', 'heavy'];
// a player who stands and shoots as soon as anyone is in range, like the kids' first game
const STAND = { goal: 0.4, hurt: 0.6, home: 0.8, safe: 0, slip: 0.05, stand: true };

export function play(a, b, mission, seed, st = {}) {
  const side = (s) => ({ name: s.sq, squad: s.sq, figs: s.jobs.map((j) => ({ r: SQUAD_JOBS[s.sq][j], p: 0 })) });
  const B = R.newBattle('skirmish', [side(a), side(b)], Math.imul(seed, 0x9E3779B1) ^ (seed << 7)); // far apart, or neighbouring games roll alike
  let n = seed; const rnd = () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return ((n >>> 7) % 1e6) / 1e6; };
  R.setMission(B, mission); R.startSkirmish(B);
  const lv = [a.lv || 'hard', b.lv || 'hard'];
  let guard = 0;
  let movedThis = false;
  const add = (k, v = 1) => { st[k] = (st[k] || 0) + v; };
  while (B.phase !== 'over' && B.round <= 9) {
    if ((guard += 1) > 5000) throw new Error('never ended');
    if (B.phase === 'roll') { R.rollFirst(B); if (B.round === 1) st.f1 = B.side; continue; }
    if (B.shot) {
      if (R.reroll(B)) R.useReroll(B);
      if (B.shot.stage === 'hit') R.rollSaves(B); else { const s = R.finishShot(B); add('stuck', s.stuck); add('homes', s.home ? 1 : 0); }
      continue;
    }
    let s = nextStep(B, lv[B.side], rnd);
    if (lv[B.side].stand && s.do === 'move') { const up = B.turn || (R.pick(B, s.f) && B.turn); if (R.targets(B).length) s = up.shot ? { f: s.f, do: 'end' } : { f: s.f, do: 'fire', at: R.targets(B)[0].id }; }
    if (!B.turn) { add('turns'); movedThis = false; }
    if (s.do === 'move' && !movedThis) { add('moved'); movedThis = true; }
    if (s.do === 'fire') add('shots');
    add(s.do);
    if (!doStep(B, s)) { add('bad'); if (!R.endTurn(B)) { R.pick(B, s.f); R.endTurn(B); } }
  }
  add('games'); add('rounds', B.round); if (B.phase !== 'over') { add('open'); return 0.5; }
  if (B.winner === st.f1) add('first');
  return B.winner === 0 ? 1 : 0;
}
/** a's wins in 100 against b, each playing both sides. */
export function match(a, b, mission, n, st = {}) {
  let w = 0;
  for (let i = 0; i < n; i += 1) w += i % 2 ? 1 - play(b, a, mission, 7919 * i + 13, st) : play(a, b, mission, 7919 * i + 13, st);
  return (w / n) * 100;
}
const N = Number(process.argv[2]) || 40;
const part = process.argv[3];
const each = (a, b, st) => { const x = R.MISSION_IDS.map((m) => match(a, b, m, N, st)); return `${Math.round(x.reduce((p, q) => p + q) / 6)} in 100 [${R.MISSION_IDS.map((m, i) => `${m} ${Math.round(x[i])}`).join(', ')}]`; };
const S = (sq, jobs, lv) => ({ sq, jobs, lv });
if (part === 'levels') for (const [p, q] of [['hard', 'normal'], ['normal', 'easy'], ['hard', 'easy']]) console.log(p, 'against', q, each(S('rangers', T, p), S('rangers', T, q)));
if (part === 'stand') for (const J of [T, T3]) console.log('stand and shoot against normal,', J.length, 'a side', each(S('rangers', J, STAND), S('rangers', J, 'normal')));
if (part === 'missions') for (const J of [T, T3]) for (const m of R.MISSION_IDS) { const st = {}; match(S('rangers', J), S('tide', J), m, N * 2, st); const p = (k) => Math.round((100 * (st[k] || 0)) / st.turns); console.log(J.length, m.padEnd(8), `moved ${p('moved')}% of turns, shot ${p('shots')}%, job ${p('job')}%, homes a round ${(st.homes / st.rounds).toFixed(1)}, shots a home ${(st.shots / st.homes).toFixed(1)}, rounds ${(st.rounds / st.games).toFixed(1)}, first side wins ${Math.round((100 * (st.first || 0)) / st.games)}, open ${st.open || 0}, bad ${st.bad || 0}`); }
// every clan against every other in every mission: with heroes, without, and a hero against troopers
const H = ['hero', 'leader', 'line', 'spec'];
if (part === 'squads') for (const [i, a] of KIT_SQUADS.entries()) for (const b of KIT_SQUADS.slice(i + 1)) for (const [x, y] of [[T, T], [H, H], [H, T], [T, H]]) console.log(`${a}${x === H ? ' with hero' : ''} against ${b}${y === H ? ' with hero' : ''}:`, each(S(a, x), S(b, y)));
// what a figure is worth: in the place of a second plain trooper (a hero: of two)
if (part === 'units') for (const sq of KIT_SQUADS) { for (const u of ['heavy', 'sharp', 'spec']) console.log(sq, u, each(S(sq, ['leader', 'line', u]), S(sq, ['leader', 'line', 'line']))); console.log(sq, 'hero', each(S(sq, ['leader', 'line', 'hero']), S(sq, ['leader', 'line', 'line', 'line']))); }
