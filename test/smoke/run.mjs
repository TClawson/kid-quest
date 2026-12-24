// Runs the browser smoke tests, all of them or one share of them.
//   node test/smoke/run.mjs              every script, one after another
//   node test/smoke/run.mjs --shard 2/6  the second of six shares (CI runs
//                                        the six shares side by side)
// The list of scripts is the `test:smoke` line in package.json: add a new
// smoke test there, as before, and it is picked up here and given a share.
// Unlike the old && chain, a failing script does not stop the rest of its
// share: every script runs and the failures are listed at the end.
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

// Seconds each script took on CI (job of 2026-12-05, PR #179). Only used to
// even out the shares; a script missing here counts as SECONDS_IF_UNKNOWN.
// Refresh it from the "took" lines this runner prints when shares drift.
const SECONDS = {
  smoke: 6, linger: 500, 'keys-app': 34, timer: 231, rewards: 7, buddies: 5, redraw: 10, sports: 17, specials: 11,
  arcticfox: 19, wizard: 35, allowance: 12, turns: 3, layout: 41, listen: 110,
  play: 184, fishing: 48, phototrain: 179, zoomers: 4, prints: 11, bike: 34, dig: 33,
  sledding: 32, football: 33, mapvariants: 5, skirace: 27, saturday: 10,
  treasure: 16, habits: 45, music: 57, songbook: 99, studio: 161, notomatic: 34,
  notolab: 68, compose: 38, testrec: 7, nfc: 7, station: 18, 'station-anywhere': 13, usbreader: 15, 'reward-reminder': 5,
  'house-quests': 21, evening: 10, choresets: 3, little: 105, planner: 19, charts: 2,
  'parent-today': 13, 'kid-today': 36, 'kid-hud': 180, placecards: 57, turntable: 33,
  'village-shows': 59, 'village-camera': 22, 'village-sleepwalk': 125,
  'xmas-house': 33, 'xmas-village': 145, 'xmas-carols': 14, 'village-talk': 19,
  vacation: 11, 'night-canvas': 75, 'night-dropped': 40, ambient: 23, meadowlife: 99, 'night-sky': 24,
  'winter-snow': 7, sealife: 15, castlelife: 45, junglelife: 15, spacelife: 60,
  craftguides: 27, tablegames: 25, battle: 25, paintguides: 20, craftrack: 16, craftlens: 30, craftpreserve: 25, cove: 60, craftmats: 60, craftbench: 20, newversion: 16,
};
const SECONDS_IF_UNKNOWN = 45;

const line = JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:smoke'];
const scripts = [...line.matchAll(/node (test\/smoke\/[\w.-]+\.mjs)/g)].map((m) => m[1]);
const nameOf = (s) => s.replace(/^test\/smoke\//, '').replace(/\.mjs$/, '');
const cost = (s) => SECONDS[nameOf(s)] ?? SECONDS_IF_UNKNOWN;

let mine = scripts;
const at = process.argv.indexOf('--shard');
if (at > 0) {
  const [k, n] = process.argv[at + 1].split('/').map(Number);
  if (!(n >= 1 && k >= 1 && k <= n)) throw new Error('use --shard K/N, for example --shard 2/6');
  // Longest first, each to the share with the least time so far. Ties keep
  // package.json order, so every machine works out the same shares.
  const shares = Array.from({ length: n }, () => ({ total: 0, list: [] }));
  const order = scripts.map((s, i) => ({ s, i })).sort((a, b) => cost(b.s) - cost(a.s) || a.i - b.i);
  for (const { s } of order) {
    const least = shares.reduce((best, sh) => (sh.total < best.total ? sh : best));
    least.total += cost(s);
    least.list.push(s);
  }
  const keep = new Set(shares[k - 1].list);
  mine = scripts.filter((s) => keep.has(s));
  console.log(`share ${k} of ${n}: ${mine.length} of ${scripts.length} scripts, about ${Math.round(shares[k - 1].total / 60)} min`);
}

/** Seconds before a script counts as hanging: far more than any of them takes. */
const LIMIT = (script) => Math.max(600, 3 * cost(script));

function run(script) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script], { stdio: 'inherit' });
    // a script that hangs fails, or it holds up the deploy for hours (notolab.mjs did on 2026-12-24)
    const late = setTimeout(() => { console.log(`${script} hangs: stopped after ${LIMIT(script) / 60} min`); child.kill('SIGKILL'); }, LIMIT(script) * 1000);
    child.on('exit', (code, signal) => { clearTimeout(late); resolve(code === 0 ? 0 : code ?? signal); });
  });
}

const failed = [];
for (const script of mine) {
  console.log(`\n▶ ${script}`);
  const start = Date.now();
  const code = await run(script);
  const took = Math.round((Date.now() - start) / 1000);
  console.log(`${code === 0 ? '✔' : '✘'} ${script} took ${took} s${code === 0 ? '' : ` (exit ${code})`}`);
  if (code !== 0) failed.push(script);
}

if (failed.length) {
  console.log(`\n${failed.length} smoke script(s) failed:\n  ${failed.join('\n  ')}`);
  process.exit(1);
}
console.log(`\nall ${mine.length} smoke scripts passed`);
