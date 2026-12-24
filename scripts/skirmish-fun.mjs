// A rough gauge of fun for Portal Skirmish: how much the players' choices matter, how much the dice do,
// and whether a game stays open. Computer players only see what they can count, so this finds dull spots;
// it doesn't say that a game is fun.
// Run: node scripts/skirmish-fun.mjs [part] [amount] [only this game or mission]
//   turns   what one turn's choice is worth, next to one turn's dice (slow: about 200 played-out games a choice)
//   doubt   how long both sides can still win, and how often the winner had been behind
//   skill   how often the better player wins
//   plans   four styles of play against each other in every mission
// "turns", "doubt" and "skill" also measure two other games, so that the numbers have something to stand next to:
// the kids' first game (everybody stands and shoots) and four in a row (no dice at all).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as R from '../js/battlerules.js';
import { nextStep, doStep, LEVELS } from '../js/skirmishai.js';
import { SQUAD_JOBS, KIT_SQUADS, JOBS } from '../js/tablegames.js';

const random = (seed) => { let n = stir(seed); return () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), n | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// neighbouring numbers make neighbouring dice, so every seed is stirred well first
const stir = (n) => { let h = Math.imul(n ^ 0x9E3779B9, 0x85EBCA6B); h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35); h = Math.imul(h ^ (h >>> 16), 0x27D4EB2F); return h ^ (h >>> 15); };
const mean = (x) => x.reduce((a, b) => a + b, 0) / (x.length || 1);
const vary = (x) => { const m = mean(x); return x.length > 1 ? x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1) : 0; };

// ---------- the games, all with the same five functions ----------
// start(seed) a new game; side(g) who is up, or null at the end; copy(g, seed) with other dice to come;
// step(g, level, rnd, choice) does the choice, or what a player of that level does; choices(g, rnd) the
// moves a fair player might think of, the best player's own first. won(g): 1 when side 0 won, 0, or 0.5.

/** A whole turn of one figure is one step here. */
const skirmish = (mission) => ({
  start(seed) {
    const r = random(seed);
    const pickOf = (n) => Math.floor(r() * n);
    const a = pickOf(KIT_SQUADS.length); const b = (a + 1 + pickOf(KIT_SQUADS.length - 1)) % KIT_SQUADS.length;
    const jobs = r() < 0.5 ? JOBS.slice(1) : ['hero', 'leader', 'line', 'spec'];
    const g = R.newBattle('skirmish', [a, b].map((i) => ({ name: '', squad: KIT_SQUADS[i], figs: jobs.map((j) => ({ r: SQUAD_JOBS[KIT_SQUADS[i]][j], p: 0 })) })), stir(seed));
    R.setMission(g, mission); R.startSkirmish(g); this.settle(g);
    return g;
  },
  settle(g) { while (g.phase === 'roll' && g.round <= 9) R.rollFirst(g); },
  side: (g) => (g.phase === 'over' || g.round > 9 ? null : g.side),
  won: (g) => (g.phase !== 'over' ? 0.5 : g.winner === 0 ? 1 : 0),
  copy(g, seed) { const { map } = g; const c = JSON.parse(JSON.stringify(g)); c.map = map; c.seed = stir(seed); return c; },
  choices(g, rnd) {
    const out = new Map();
    for (let i = 0; i < 24 && out.size < 7; i += 1) { const s = nextStep(g, i ? { ...LEVELS.hard, slip: 1.2 } : 'hard', rnd); out.set(JSON.stringify(s), s); }
    return [...out.values()];
  },
  step(g, level, rnd, choice) {
    const f = (choice || (choice = nextStep(g, level, rnd))).f;
    for (let i = 0, s = choice; i < 40; i += 1, s = nextStep(g, level, rnd)) {
      if (!doStep(g, s)) { if (!g.turn) R.pick(g, f); R.endTurn(g); }
      while (g.shot) { if (R.reroll(g)) R.useReroll(g); if (g.shot.stage === 'hit') R.rollSaves(g); else R.finishShot(g); }
      if (!g.turn) break;
    }
    this.settle(g);
  },
});

/** The kids' first game: five a side at Mid behind cover, nobody moves, nobody comes back, five rounds. */
const shootout = {
  start(seed) { return { seed, up: seed & 1, round: 1, f: [0, 1].map(() => [2, 2, 4, 2, 1].map((d) => ({ d, hp: 2, done: false }))) }; },
  copy: (g, seed) => ({ ...g, seed, f: g.f.map((s) => s.map((x) => ({ ...x }))) }),
  left: (g, s) => g.f[s].filter((x) => x.hp > 0).length,
  side(g) { return g.round > 5 || !this.left(g, 0) || !this.left(g, 1) ? null : g.up; },
  won(g) { const [a, b] = [this.left(g, 0), this.left(g, 1)]; return a === b ? 0.5 : a > b ? 1 : 0; },
  all(g) { const out = []; g.f[g.up].forEach((x, i) => { if (x.hp > 0 && !x.done) g.f[1 - g.up].forEach((y, k) => { if (y.hp > 0) out.push([i, k]); }); }); return out; },
  worth: (g, [i, k]) => { const x = g.f[g.up][i]; const y = g.f[1 - g.up][k]; return x.d * 0.3 + (y.done ? 0 : y.d * 0.5) + (y.hp === 1 ? 1.5 : 0); },
  choices(g, rnd) { const all = this.all(g).sort((a, b) => this.worth(g, b) - this.worth(g, a)); return [all[0], ...all.slice(1).sort(() => rnd() - 0.5).slice(0, 6)]; },
  step(g, level, rnd, choice) {
    const noise = { easy: 6, normal: 2, hard: 0.01 }[level] ?? 0;
    const [i, k] = choice || this.all(g).map((c) => [this.worth(g, c) + (rnd() - 0.5) * noise, c]).sort((a, b) => b[0] - a[0])[0][1];
    const dice = random(g.seed); g.seed = Math.floor(dice() * 2 ** 31);
    for (let n = 0; n < g.f[g.up][i].d; n += 1) if (dice() < 0.5 && dice() < 0.5) g.f[1 - g.up][k].hp -= 1;
    g.f[g.up][i].done = true;
    const ready = (s) => g.f[s].some((x) => x.hp > 0 && !x.done);
    if (ready(1 - g.up)) g.up = 1 - g.up;
    else if (!ready(g.up)) { g.round += 1; g.up = dice() < 0.5 ? 0 : 1; for (const s of g.f) for (const x of s) x.done = false; if (!ready(g.up)) g.up = 1 - g.up; }
  },
};

const row4 = {
  start: (seed) => ({ up: seed & 1, n: 0, over: null, c: Array.from({ length: 7 }, () => []) }),
  copy: (g) => ({ ...g, c: g.c.map((x) => [...x]) }),
  side: (g) => (g.over === null ? g.up : null),
  won: (g) => g.over,
  all: (g) => [3, 2, 4, 1, 5, 0, 6].filter((x) => g.c[x].length < 6),
  makes(g, x, s) { const y = g.c[x].length; return [[1, 0], [0, 1], [1, 1], [1, -1]].some(([dx, dy]) => { let n = 1; for (const d of [1, -1]) for (let i = 1; i < 4 && g.c[x + dx * d * i]?.[y + dy * d * i] === s; i += 1) n += 1; return n > 3; }); },
  choices(g) { const best = this.think(g, 5); return [best, ...this.all(g).filter((x) => x !== best)]; },
  think(g, depth) {
    const look = (h, d) => { let v = -2; const all = this.all(h); if (!all.length) return 0; for (const x of all) if (this.makes(h, x, h.up)) return 1; if (!d) return 0; for (const x of all) { const k = this.copy(h); this.put(k, x); v = Math.max(v, -0.95 * look(k, d - 1)); if (v > 0.5) break; } return v; };
    return this.all(g).map((x) => { if (this.makes(g, x, g.up)) return [9, x]; const k = this.copy(g); this.put(k, x); return [-look(k, depth) - Math.abs(x - 3) * 0.02, x]; }).sort((a, b) => b[0] - a[0])[0][1];
  },
  put(g, x) { if (this.makes(g, x, g.up)) g.over = g.up === 0 ? 1 : 0; g.c[x].push(g.up); g.n += 1; g.up = 1 - g.up; if (g.n === 42 && g.over === null) g.over = 0.5; },
  step(g, level, rnd, choice) {
    const all = this.all(g);
    this.put(g, choice ?? (level === 'hard' ? this.think(g, 3) : level === 'normal' ? this.think(g, 1) : all.find((x) => this.makes(g, x, g.up)) ?? all[Math.floor(rnd() * all.length)]));
  },
};
const GAMES = { ...Object.fromEntries(R.MISSION_IDS.map((m) => [m, skirmish(m)])), 'first game': shootout, 'four in a row': row4 };

// ---------- the measures ----------

/** Plays a game out. levels: how each side plays. Returns won(). */
function playOut(G, g, rnd, levels = ['hard', 'hard']) { while (G.side(g) !== null) G.step(g, levels[G.side(g)], rnd); return G.won(g); }
/** Four in a row has no dice: its players slip a little instead, or every game would go the same way. */
const loose = (G) => (G === row4 ? ['normal', 'normal'] : ['hard', 'hard']);
/** How often side s wins from here, played out n times: the list of results. */
const tries = (G, g, s, n, seed) => Array.from({ length: n }, (_, i) => { const c = G.copy(g, seed + i * 7919); if (G === row4) { const r = random(seed + i); for (let k = 0; k < 2 && G.side(c) !== null; k += 1) if (r() < 0.5) G.step(c, 'easy', r); } const w = playOut(G, c, random(seed + i * 31), loose(G)); return s ? 1 - w : w; });

const JOB = {
  /** One turn somewhere in a game: every choice played out 100 times, the best one's dice looked at closer. */
  turns(name, i) {
    const G = GAMES[name]; const rnd = random(i * 101 + 7); const seed = i * 1009 + 17;
    const probe = G.start(seed); let len = 0;
    while (G.side(probe) !== null) { G.step(probe, 'normal', rnd); len += 1; }
    const stop = Math.floor(rnd() * len * 0.9);
    const g = G.start(seed); for (let k = 0; k < stop && G.side(g) !== null; k += 1) G.step(g, 'normal', rnd);
    if (G.side(g) === null) return null;
    const s = G.side(g); const all = G.choices(g, rnd); if (all.length < 2) return { n: 1 };
    const M = 100;
    const res = all.map((c) => Array.from({ length: M }, (_, k) => { const x = G.copy(g, seed + k * 7919 + 5); const r = random(seed + k * 31); G.step(x, 'hard', r, c); return tries(G, x, s, 1, seed + k * 131 + 3)[0]; }));
    // choose with one half of the games, count with the other: no credit for a lucky streak
    const half = (h) => res.map((x) => mean(x.filter((_, k) => k % 2 === h)));
    const out = { n: all.length, best: 0, second: 0, own: 0, worst: 0, avg: 0 };
    for (const h of [0, 1]) {
      const a = half(h); const b = half(1 - h); const by = a.map((_, k) => k).sort((p, q) => a[q] - a[p]);
      out.best += b[by[0]] / 2; out.second += b[by[1]] / 2; out.worst += b[by.at(-1)] / 2; out.own += b[0] / 2; out.avg += mean(b) / 2;
    }
    const m = res.map(mean);
    const [a, b] = [half(0), half(1)];
    out.choice = a.reduce((n, x, k) => n + (x - mean(a)) * (b[k] - mean(b)), 0) / (a.length - 1); // what both halves agree on
    const top = m.indexOf(Math.max(...m));
    // the same choice with eight different rolls
    const rolls = Array.from({ length: 8 }, (_, k) => { const x = G.copy(g, seed + k * 50021 + 11); G.step(x, 'hard', random(seed), all[top]); return tries(G, x, s, 30, seed + k * 777 + 1); });
    out.dice = G === row4 ? 0 : vary(rolls.map(mean)) - mean(rolls.map((x) => vary(x) / 30));
    return out;
  },
  /** One game between equals, looked at ten times on the way. */
  doubt(name, i) {
    const G = GAMES[name]; const seed = i * 1013 + 29; const lv = loose(G);
    const trail = []; const g = G.start(seed); const rnd = random(seed);
    while (G.side(g) !== null) { trail.push(G.copy(g, 1)); if (G === row4 && trail.length < 4) G.step(g, 'easy', rnd); else G.step(g, lv[0], rnd); }
    const w = G.won(g); if (w === 0.5) return null;
    return [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((q) => mean(tries(G, trail[Math.floor(q * trail.length)], w ? 0 : 1, 40, seed + q * 1000 | 0)));
  },
  /** One game each way between two levels. */
  skill([name, p, q], i) { const G = GAMES[name]; const r = random(i * 97 + 1); return (playOut(G, G.start(i * 1021 + 2), r, [p, q]) + 1 - playOut(G, G.start(i * 1021 + 2), r, [q, p])) / 2; },
};
// four ways to play the same clan as well as the hard player: what each one cares about most
const STYLES = { balanced: LEVELS.hard, hunter: { ...LEVELS.hard, goal: 0.9, hurt: 1, home: 1.5 }, racer: { ...LEVELS.hard, goal: 2.6, hurt: 0.4, home: 0.5, safe: 0.1 }, careful: { ...LEVELS.hard, safe: 0.8 } };
JOB.plans = ([m, p, q], i) => JOB.skill([m, STYLES[p], STYLES[q]], i);

if (!isMainThread) for (const [k, what, i] of workerData.list) parentPort.postMessage([k, JOB[workerData.part](what, i)]);
/** Does jobs [what, i] on every core. */
async function run(part, jobs) {
  const out = []; const n = cpus().length; const list = jobs.map((j, k) => [k, ...j]);
  await Promise.all(Array.from({ length: n }, (_, c) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part, list: list.filter((_, k) => k % n === c) } }); w.on('message', ([k, v]) => { out[k] = v; }); w.on('error', no); w.on('exit', ok); })));
  return out;
}

const pc = (x) => String(Math.round(100 * x)).padStart(3);
if (isMainThread) {
  const [, , part = 'turns', amount, only] = process.argv;
  const names = Object.keys(GAMES).filter((n) => !only || n === only);
  const N = Number(amount) || { turns: 24, doubt: 40, skill: 60, plans: 40 }[part];
  const grid = (whats) => whats.flatMap((w) => Array.from({ length: N }, (_, i) => [w, i]));
  const whats = part === 'skill' ? names.flatMap((n) => [['hard', 'normal'], ['normal', 'easy'], ['hard', 'easy']].map((x) => [n, ...x]))
    : part === 'plans' ? R.MISSION_IDS.filter((m) => names.includes(m)).flatMap((m) => Object.keys(STYLES).flatMap((p, i, a) => a.slice(i + 1).map((q) => [m, p, q]))) : names;
  const res = await run(part, grid(whats));
  const of = (k) => res.slice(k * N, (k + 1) * N).filter((x) => x !== null);
  whats.forEach((w, k) => {
    const x = of(k);
    if (part === 'skill' || part === 'plans') { console.log(w[0].padEnd(14), `${w[1]} against ${w[2]}`.padEnd(26), pc(mean(x)), 'in 100'); return; }
    if (part === 'doubt') { console.log(w.padEnd(14), 'winner\'s chance on the way:', x[0].map((_, i) => pc(mean(x.map((y) => y[i])))).join(' '), ' had been under 35:', pc(mean(x.map((y) => (Math.min(...y) < 0.35 ? 1 : 0)))), 'of 100 games'); return; }
    const c = x.filter((y) => y.n > 1); const a = (key) => mean(c.map((y) => y[key]));
    const sd = (key) => Math.sqrt(Math.max(0, a(key)));
    console.log(w.padEnd(14), `choices ${mean(x.map((y) => y.n)).toFixed(1)}, best over average ${pc(a('best') - a('avg'))}, best over second ${pc(a('best') - a('second'))}, best over worst ${pc(a('best') - a('worst'))}, best over the hard player's own ${pc(a('best') - a('own'))}; a turn moves the odds: choice ${pc(sd('choice'))}, dice ${pc(sd('dice'))}`);
  });
}
