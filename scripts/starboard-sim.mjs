// Lets the robots play Starboard against each other (js/starboard.js, js/starboardai.js), to see whether
// the game is fair, uses every piece, stays open and rewards thinking.
// Run: node scripts/starboard-sim.mjs [games per line] [part]
//   games   who wins and how, how long, which pieces move and take
//   levels  how often the better robot wins
//   pieces  how often a side without one of its pieces wins
//   paper   the same as games, with so many of each side's pieces only paper (the same ones on both sides)
//   styles  other ways to play against the robot's own
//   starts  how much the setups and craters decide (the only luck there is)
//   choices what a turn's choice is worth: the best move against the second, the average and the worst
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as S from '../js/starboard.js';
import { LEVELS, TASTE, think, bestMove, randomSetup, random } from '../js/starboardai.js';
import { JOBS } from '../js/tablegames.js';

const mean = (x) => x.reduce((a, b) => a + b, 0) / (x.length || 1);
const EVEN = { ...LEVELS.hard, ahead: 3, calm: 3, most: 6000 }; // good and quick: the player of most measures
const STYLES = {
  'stays at home': { ...TASTE, row: [0, -4, -8, -12, -16, -20, -24], hero: [0, 0, 0, 0, 0, 0, 0], guard: 30 },
  'hero runs': { ...TASTE, hero: TASTE.hero.map((x) => x * 2.5) },
  'troopers run': { ...TASTE, row: TASTE.row.map((x) => x * 2) },
  hunts: { ...TASTE, piece: TASTE.piece.map((x) => x * 1.6) },
};

function start(seed, up, gone, paper = 0) {
  const r = random(seed);
  const craters = new Set(); while (craters.size < 4) craters.add(16 + Math.floor(r() * 32));
  const at = [...randomSetup(0, r), ...randomSetup(1, r)];
  if (gone != null) at[gone] = -1;
  const list = JOBS.map((_, i) => i).sort((a, b) => ((a * 7 + seed) % 6) - ((b * 7 + seed) % 6)).slice(0, paper);
  return S.position(at, craters, up, Array.from({ length: 12 }, (_, i) => list.includes(i % 6)));
}
/** Plays on to the end. Returns side 0's result; st gathers what happened. */
function play(p, levels, rnd, st = {}) {
  let ahead = 0;
  Object.assign(st, { turns: 0, moved: {}, took: {}, leads: 0, takes: 0, end: '' });
  while (p.over === null) {
    const m = bestMove(p, levels[p.up], rnd);
    const me = p.up; const job = JOBS[m.i % 6];
    st.moved[job] = (st.moved[job] || 0) + 1;
    if (m.take.length) { const how = m.via ? 'jump' : m.ray ? `${job} ray` : `${job} lands`; st.took[how] = (st.took[how] || 0) + m.take.length; st.takes += m.take.length; }
    const crossed = !m.ray && S.isFar(m.to, me);
    const hero = m.take.some((x) => x % 6 === 0);
    S.make(p, m); st.turns += 1;
    const d = Math.sign(p.lost[1] - p.lost[0]);
    if (d && ahead && d !== ahead) st.leads += 1;
    if (d) ahead = d;
    if (p.over !== null) st.end = p.over === 'tie' ? 'draw' : hero ? 'took the hero' : crossed ? (job === 'hero' ? 'hero across' : 'two across') : 'quiet, more or ahead';
  }
  return p.over === 'tie' ? 0.5 : 1 - p.over;
}
/** a's result against b; every other game the seats change, every other two who starts. */
const duel = (a, b, i, gone) => { const seat = i & 1; const p = start(i * 11 + 3, (i >> 1) & 1, gone == null ? null : gone + seat * 6); const w = play(p, seat ? [b, a] : [a, b], random(i * 5 + 1)); return seat ? 1 - w : w; };

const JOB = {
  games: (paper, i) => { const st = {}; const w = play(start(i * 7 + 1, i & 1, null, paper || 0), [EVEN, EVEN], random(i * 3 + 2), st); return { ...st, first: i & 1 ? 1 - w : w }; },
  levels: ([a, b], i) => duel(a, b, i),
  pieces: (j, i) => duel(EVEN, EVEN, i, j),
  styles: (k, i) => duel({ ...EVEN, taste: STYLES[k] }, EVEN, i),
  starts: (_, i) => Array.from({ length: 16 }, (__, k) => play(start(i * 13 + 5, k & 1), [{ ...EVEN, slip: 12 }, { ...EVEN, slip: 12 }], random(i * 100 + k))),
  choices(_, i) { // a turn somewhere in a game: the best few moves, some others, each played out
    const rnd = random(i * 17 + 9);
    const loose = { ...EVEN, slip: 12 };
    const p = start(i * 19 + 4, i & 1);
    const stop = 2 + Math.floor(rnd() * 34);
    for (let k = 0; k < stop; k += 1) { S.make(p, bestMove(p, loose, rnd)); if (p.over !== null) return null; }
    const list = think(p, EVEN, rnd, true);
    const pick = [...new Set([0, 1, 2, 3, ...[0.3, 0.6, 0.99].map((q) => Math.floor(q * list.length))])].filter((k) => k < list.length);
    const res = pick.map((k) => Array.from({ length: 24 }, (__, n) => { const c = S.copy(p); S.make(c, list[k].m); const w = c.over === null ? play(c, [loose, loose], random(i * 1000 + n)) : c.over === 'tie' ? 0.5 : 1 - c.over; return p.up ? 1 - w : w; }));
    const half = (h) => res.map((x) => mean(x.filter((__, n) => n % 2 === h)));
    const out = { n: list.length, second: 0, avg: 0, worst: 0 };
    for (const h of [0, 1]) { // chosen with one half, counted with the other
      const a = half(h); const b = half(1 - h); const by = a.map((__, k) => k).sort((x, y) => a[y] - a[x]);
      out.second += (b[by[0]] - b[by[1]]) / 2; out.avg += (b[by[0]] - mean(b)) / 2; out.worst += (b[by[0]] - b[by.at(-1)]) / 2;
    }
    return out;
  },
};
if (!isMainThread) for (const [k, part, what, i] of workerData) parentPort.postMessage([k, JOB[part](what, i)]);
async function run(part, what, n) {
  const jobs = Array.from({ length: n }, (_, i) => [i, part, what, i]); const c = cpus().length; const out = [];
  await Promise.all(Array.from({ length: c }, (_, k) => new Promise((ok, no) => { new Worker(fileURLToPath(import.meta.url), { workerData: jobs.filter((__, i) => i % c === k) }).on('message', ([i, v]) => { out[i] = v; }).on('error', no).on('exit', ok); })));
  return out.filter((x) => x !== null);
}
const pc = (x) => `${Math.round(100 * x)}`;
const shares = (list) => { const t = {}; for (const o of list) for (const [k, n] of Object.entries(o)) t[k] = (t[k] || 0) + n; const all = Object.values(t).reduce((a, b) => a + b, 0); return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${pc(n / all)}`).join(', '); };

if (isMainThread) {
  const n = Number(process.argv[2]) || 200;
  const part = process.argv[3] || 'games';
  for (const paper of part === 'games' ? [0] : part === 'paper' ? [2, 4, 6] : []) {
    if (paper) console.log(`${paper} of 6 only paper:`);
    const g = await run('games', paper, n); const t = g.map((x) => x.turns).sort((a, b) => a - b);
    console.log(`the first player wins ${pc(mean(g.map((x) => x.first)))} in 100; turns ${t[n >> 1]} (most games ${t[Math.floor(n * 0.1)]} to ${t[Math.floor(n * 0.9)]}); ${mean(g.map((x) => x.takes)).toFixed(1)} pieces taken, the lead changes ${mean(g.map((x) => x.leads)).toFixed(2)} times`);
    console.log('ends:', shares(g.map((x) => ({ [x.end]: 1 })))); console.log('moves:', shares(g.map((x) => x.moved))); console.log('takes:', shares(g.map((x) => x.took)));
  }
  if (part === 'levels') for (const [a, b] of [['hard', 'normal'], ['normal', 'easy'], ['hard', 'easy']]) console.log(a, 'against', b, pc(mean(await run('levels', [a, b], n))), 'in 100');
  if (part === 'pieces') for (let j = 1; j < 6; j += 1) console.log('without the', JOBS[j], pc(mean(await run('pieces', j, n))), 'in 100');
  if (part === 'styles') for (const k of Object.keys(STYLES)) console.log(k, pc(mean(await run('styles', k, n))), 'in 100');
  if (part === 'starts') { const r = (await run('starts', null, n)).map(mean); const m = mean(r); const sd = Math.sqrt(Math.max(0, mean(r.map((x) => (x - m) ** 2)) - mean(r.map((x) => (x * (1 - x)) / 15)))); console.log(`one start or another moves the odds by about ${pc(sd)} in 100`); }
  if (part === 'choices') { const r = await run('choices', null, n); console.log(`${mean(r.map((x) => x.n)).toFixed(0)} moves to choose from; the best beats the second by ${pc(mean(r.map((x) => x.second)))}, the average of seven by ${pc(mean(r.map((x) => x.avg)))}, the worst by ${pc(mean(r.map((x) => x.worst)))} in 100`); }
}
