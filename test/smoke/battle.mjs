// The battle screen of the two tabletop games (js/battle.js) in the real app, at the buddy
// station's size (1280 x 720). From the guide shelf: a Portal Skirmish between two kids on its map
// of hexes: a figure steps on, a shot hits (the defender rolls their own saves), Undo gives back the
// battle as it was, a reload finds the battle where it stopped, and it can be ended without a
// record. Then some turns against the robot, and a whole Starboard game: a piece is taken, the hero falls, Undo takes the win back,
// and only "All done" writes the records, once. Then Starboard against the robot, on the screen's board. At the end the setup on an upright phone.
// Nothing here waits a fixed time: the dice decide what comes next, so the test looks and answers.
// Run: node test/smoke/battle.mjs [outDir]
// (needs `ln -s /opt/node-tools/node_modules node_modules` when node_modules is missing)
import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, fallbackHash } from '../../js/logic.js';
import { openKid } from '../helpers/open-kid.mjs';
import * as R from '../../js/battlerules.js';
import { distance } from '../../js/hexmap.js';
import { JOBS, SQUAD_JOBS } from '../../js/tablegames.js';

const out = (process.argv[2] || 'previews/battle').replace(/\/$/, '');
fs.mkdirSync(out, { recursive: true });

const s = emptyState();
s.settings.pinHash = fallbackHash('kidquest:1234');
s.settings.sound = false;
s.settings.questView = 'village';
for (const [id, name, species] of [['kid_ava', 'Ava', 'fox'], ['kid_ben', 'Ben', 'cat']]) {
  s.kids.push({ id, name, color: '#ff6b6b', tasks: defaultTasks(), startDate: '2026-12-01', seenUnlocks: [], seenMoves: [], owned: [], spent: 0, buddy: { species, outfit: { background: 'bg-meadow' } } });
}

const KID = '[data-action="open-kid"][data-id="kid_ava"]';

const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const has = (q) => page.locator(`[data-b="${q}"]:not([disabled])`).count();
const press = (q) => page.click(`[data-b="${q}"]:not([disabled])`);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const battle = () => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.battle') || 'null'));
const craft = (id) => page.evaluate((k) => JSON.parse(localStorage.getItem('kidquest.v1')).kids.find((x) => x.id === k).craft || {}, id);
const shelf = async (game) => {
  await page.evaluate(async () => (await import('./js/craftguides.js')).openGuides());
  await page.click(`.guide-battle[data-id="${game}"]`);
  await page.waitForSelector('.battle');
};
/** Answers what a shot asks (save, reroll) until the map is back. */
async function afterShot() {
  let saved = false;
  for (let i = 0; i < 300; i += 1) {
    if (await has('saves:')) { if (!saved) await shot('3-roll-to-save'); saved = true; await press('saves:'); }
    else if (await has('keepit:')) await press('keepit:');
    else if (await page.locator('.bt-play[data-view="map"]').count()) return saved;
    await page.waitForTimeout(100);
  }
  throw new Error('the shot never ended');
}
const hex = (id) => page.click(`.hx-tap[data-b="hex:${id}"] > polygon >> nth=0`);
/** Puts a battle in the place of the paused one and opens the screen on it, like a restart. */
async function restart(b) {
  await page.evaluate((x) => { localStorage.setItem('kidquest.battle', JSON.stringify(x)); Storage.prototype.setItem = () => {}; }, b);
  await page.reload();
  await openKid(page, KID);
  await shelf('portal-skirmish');
}

await page.goto(site.url);
await page.evaluate((v) => localStorage.setItem('kidquest.v1', JSON.stringify(v)), s);
await page.reload();
await openKid(page, KID);

// ---- Portal Skirmish ----
await shelf('portal-skirmish');
await press('who:0:kid_ava');
await press('who:1:kid_ben');
await shot('1-setup');
await press('start:');
await page.waitForSelector('.bt-map');
const map1 = JSON.stringify((await battle()).map);
await press('newmap:');
assert.notEqual(JSON.stringify((await battle()).map), map1, 'another map');
await press('undo:');
assert.equal(JSON.stringify((await battle()).map), map1);
await press('built:');
await press('mpick:0');
await press('mgo:');
await press('first:');
const mine = () => page.waitForFunction(() => /tap the figure that goes now/.test(document.querySelector('.bt-panel')?.textContent || ''));
await mine();
// a figure steps on: it is picked at the side, and a green hex takes it
let b = await battle();
const side = b.side;
const line = `${side}2`; const leader = `${1 - side}1`;
await press(`tap:${line}`);
const go = await page.locator('.hx-tap').first().getAttribute('data-b');
await hex(go.slice(4));
b = await battle();
assert.equal(b.figs.find((f) => f.id === line).at, go.slice(4), 'it stands where the kid tapped');
assert.equal(b.turn.left, 1);
await shot('2-map');
// the paused battle, with an enemy two hexes away and a seed whose next shot hits
const cells = R.board(b).list.filter((c) => c.kind !== 'rock');
const f = b.figs.find((x) => x.id === line); const enemy = b.figs.find((x) => x.id === leader);
enemy.at = cells.find((c) => { enemy.at = c.id; return c.id !== f.at && R.sight(b, f, enemy)?.range === 1; }).id;
b.seed = [...Array(1000).keys()].find((n) => { const c = structuredClone({ ...b, seed: n }); R.fire(c, leader); return R.hitsOf(c.shot) > 0; });
await restart(b);
assert.equal((await battle()).mission, 'sparks', 'a reload finds the battle where it stopped');
await hex(enemy.at);
await page.waitForSelector('[data-b="fire:"]');
assert.match(await page.textContent('.bt-panel'), /2 hexes away/, 'the screen counts the hexes itself');
await shot('2-shot');
await press('fire:');
assert.ok(await afterShot(), 'a shot that hits lets the other side roll to save');
await shot('4-after-the-shot');
await press('undo:');
await page.waitForSelector('.bt-play[data-view="map"]');
assert.deepEqual((await battle()).figs.find((x) => x.id === leader), enemy, 'Undo takes the whole shot back');

// ending a battle early keeps nothing
await press('menu:');
await press('quit:');
await press('quit2:');
await page.waitForSelector('.bt-setup');
assert.equal(await battle(), null);
assert.equal((await craft('kid_ava')).fgames || 0, 0, 'a battle that was ended counts for nobody');

// ---- the Wild Runners against the Castle Guard: their own moves, tapped on the map ----
const men = (sq) => JOBS.map((j) => ({ r: SQUAD_JOBS[sq][j], p: 0 }));
b = R.newBattle('skirmish', [{ kid: 'kid_ava', name: 'Ava', squad: 'wild', figs: men('wild') }, { kid: 'kid_ben', name: 'Ben', squad: 'castle', figs: men('castle') }], 11);
b.map = { t: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], r: [0, 0, 0, 0, 0, 0, 0] };
b.built = true;
R.setMission(b, 'portal'); R.startSkirmish(b); R.rollFirst(b); b.side = 0;
const man = (job, at, s1 = 0) => Object.assign(b.figs.find((x) => x.side === s1 && x.job === job), { at });
const L = R.board(b);
man('line', 'D2'); man('spec', 'D3');
man('hero', 'E1', 1);
man('leader', L.cells.D2.near.find((c) => c.kind !== 'rock' && !R.standsOn(b, c.id)).id, 1);
const boss = b.figs.find((x) => x.id === '11');
man('line', L.list.find((c) => c.kind !== 'rock' && !R.standsOn(b, c.id) && distance(c, L.cells[boss.at]) === 2 && distance(c, L.cells.D2) === 3).id, 1); // a friend, so a shield wall
await restart(b);
await press('tap:05');
await press('job:');
assert.match(await page.textContent('.bt-panel'), /Tap the friend the tree lifts/);
await hex('D2');
await shot('4-lifting-tree');
await press('end:');
b = await battle();
assert.equal(b.figs.find((x) => x.id === '05').lift, 'D2');
// a shot from up in the tree; when both actions are spent it may still slip one hex away
b.side = 0; b.turn = null; b.figs.find((x) => x.id === '02').done = false;
await restart(b);
await press('tap:02');
await hex(boss.at);
await page.waitForSelector('[data-b="fire:"]');
assert.match(await page.textContent('.bt-panel'), /4 dice \(up in the tree: 1 more\)/);
assert.match(await page.textContent('.bt-panel'), /shield wall/);
await press('fire:');
await afterShot();
await hex((await page.locator('.hx-tap[data-b^="hex:"]').evaluateAll((els) => els.map((e) => e.dataset.b.slice(4)))).find((id) => !b.figs.some((x) => x.at === id)));
assert.match(await page.textContent('.bt-panel'), /slip away/);
await shot('4-slip-away');
// the Glassbinder's doors, then the dragon's fire
b.side = 1; b.turn = null; man('spec', 'F1', 1); for (const x of b.figs) x.done = false;
await restart(b);
await press('tap:15');
await press('job:');
await page.locator('.hx-tap[data-b^="hex:"] > polygon').first().click();
await shot('4-two-doors');
b.figs.find((x) => x.side === 1 && x.job === 'spec').at = null;
const way = L.cells.E1.near.find((c) => c.kind !== 'rock' && !R.standsOn(b, c.id));
man('heavy', way.id);
await restart(b);
await press('tap:10');
await press('job:');
await hex(way.id);
await page.waitForFunction(() => /Dragon fire/i.test(document.querySelector('.battle').textContent));
await page.waitForSelector('.bt-play[data-view="map"]');
assert.ok((await battle()).figs.find((x) => x.id === '10').used.job, 'once a game');
await press('menu:');
await press('quit:');
await press('quit2:');
await page.waitForSelector('.bt-setup');

// ---- against the robot: it says what to move, the kid only confirms ----
await press('who:0:kid_ava');
await press('robot:1');
assert.equal(await has('robot:0'), 0, 'somebody has to play');
await press('level:1:hard');
await press('start:');
await press('built:');
await press('mpick:3');
await press('mgo:');
await press('first:');
let orders = 0;
for (let i = 0; i < 600 && orders < 6; i += 1) {
  if (await has('obey:')) {
    const words = await page.textContent('.bt-panel .bt-ask');
    if (!orders) { assert.match(words, /^Put the .+ on [A-G][1-7]\.$/, 'its first figure steps on'); await shot('4-robot'); }
    const was = JSON.stringify(await battle());
    await press('obey:');
    orders += 1;
    if (/^(Put|Move)/.test(words)) assert.notEqual(JSON.stringify(await battle()), was);
  } else if (await has('saves:')) await press('saves:');
  else if (await has('keepit:')) await press('keepit:');
  else if (await has('first:')) await press('first:');
  else if (await has('end:')) await press('end:');
  else if (await page.locator('.bt-fig.to-up').count()) await page.locator('.bt-fig.to-up').first().click();
  else await page.waitForTimeout(100);
}
assert.equal(orders, 6, 'the robot keeps playing');
await page.waitForFunction(() => document.querySelector('[data-b="menu:"]'));
await press('menu:');
await press('quit:');
await press('quit2:');
await page.waitForSelector('.bt-setup');

// ---- Starboard ----
await press('game:starboard');
await press('who:0:kid_ava');
await press('who:1:kid_ben');
await press('start:');
await press('sbgo:0');
await press('tap:02');
await press('tap:12');
await press('sbdone:'); // free again once the taken piece has beamed home
await press('tap:11');
await press('sbdone:');
await press('tap:04');
await press('tap:10');
await page.waitForSelector('[data-b="leave:"], [data-b="again:"]');
await page.waitForSelector('.bt-big.winner');
await shot('5-winner');
assert.match(await page.textContent('.bt-big.winner'), /Ava wins/);
assert.equal((await craft('kid_ava')).fgames || 0, 0, 'no record before the kids are done: the win can still be taken back');
await press('undo:');
await page.waitForSelector('.bt-big.winner', { state: 'detached' });
await press('tap:10');
await page.waitForSelector('.bt-big.winner');
await press('leave:');
await page.waitForSelector('.battle', { state: 'detached' });
const [ava, ben] = [await craft('kid_ava'), await craft('kid_ben')];
const total = (c, k) => (typeof c[k] === 'object' ? Object.values(c[k]).reduce((a, n) => a + n, 0) : c[k] || 0);
assert.ok(total(ava, 'fgames') > 0 && total(ava, 'fwins') > 0, 'the winner\'s figures have a win');
assert.ok(total(ben, 'fgames') > 0 && total(ben, 'fwins') === 0, 'the other side\'s figures have a game');
assert.ok(Object.values(ava.fgames).every((n) => n === 1), 'each figure counts one game, also after Undo');

// ---- Starboard against the robot: the kid shows where the pieces stand, the robot says its moves ----
await shelf('starboard');
await press('who:0:kid_ava');
await press('robot:1');
await press('level:1:easy');
await press('start:');
await page.waitForSelector('.sb-map');
assert.equal(await page.locator('.bt-col.s1 .bt-at').count(), 0, 'the robot does not show its setup before the kid is ready');
await press('sq:0');
assert.equal((await battle()).figs[0].sq, 0, 'the hero stands where the kid tapped');
await press('deal:');
await press('placed:');
await shot('6-robot-setup');
await press('placed:');
await press('sq:27');
await press('sq:28').catch(() => press('sq:35')); // the robot's crater may lie there
assert.equal((await battle()).craters.length, 4);
await press('sbgo:0');
let told = 0;
for (let i = 0; i < 400 && told < 4 && (await battle())?.phase === 'turn'; i += 1) {
  if (await has('obey:')) {
    assert.match(await page.textContent('.bt-panel .bt-ask'), /[A-H][1-8]/, 'it names the squares');
    if (!told) await shot('6-robot-move');
    const n = (await battle()).moves;
    await press('obey:');
    const b = await battle();
    // (now and then, 1 or 2 battles in 100, the robot takes the hero this early: a winning move ends the battle, and no next turn is counted)
    assert.equal(b.moves, b.phase === 'over' ? n : n + 1);
    told += 1;
  } else if (await has('stop:')) await press('stop:');
  else if (await page.locator('.sb-map .hx-go').count()) await page.locator('.sb-map .hx-tap:has(.hx-go)').first().click();
  else if (await page.locator('.bt-fig.to-up').count()) await page.locator('.bt-fig.to-up').nth(i % (await page.locator('.bt-fig.to-up').count())).click();
  else await page.waitForTimeout(100);
}
assert.ok(told >= 2, 'the robot keeps playing');
await page.waitForFunction(() => !/thinking/.test(document.querySelector('.bt-panel')?.textContent || ''));
if ((await battle())?.phase === 'turn') {
  const n = (await battle()).moves;
  await press('undo:');
  assert.equal((await battle()).moves, n - 1, 'Undo takes the last move back');
  await press('menu:'); await press('quit:'); await press('quit2:');
  await page.waitForSelector('.bt-setup');
}
await press('leave:');

// ---- the setup on an upright phone: everything can be reached ----
await page.setViewportSize({ width: 390, height: 844 });
await shelf('starboard');
await page.waitForSelector('.bt-setup');
await shot('6-phone');
assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'nothing sticks out at the side');
await page.locator('[data-b="start:"]').scrollIntoViewIfNeeded();
await press('who:1:kid_ben');
await press('start:');
await press('sbgo:1');
await shot('7-phone-turn');

// ---- the map on an upright screen: the map, the panel and both squads all show without scrolling ----
await press('menu:'); await press('quit:'); await press('quit2:');
await page.waitForSelector('.bt-setup');
await press('leave:');
await shelf('portal-skirmish');
await press('who:0:kid_ava');
await press('who:1:kid_ben');
await press('start:');
await page.waitForSelector('.bt-play[data-view="map"]');
for (const [width, height] of [[720, 1280], [800, 1280], [412, 915]]) {
  await page.setViewportSize({ width, height });
  const box = await page.evaluate(() => Object.fromEntries(['.bt-col.s1', '.bt-map', '.bt-panel', '.bt-col.s0'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [q, [Math.round(r.top), Math.round(r.bottom)]]; })));
  const tops = Object.values(box); tops.forEach((b, i) => assert.ok(b[1] <= height + 1 && (!i || b[0] >= tops[i - 1][1]), `${width}x${height}: one under the other, all on the screen (${JSON.stringify(box)})`));
  assert.ok(box['.bt-map'][1] - box['.bt-map'][0] >= 250, `${width}x${height}: a map big enough to tap`);
}
await shot('8-phone-map');

assert.deepEqual(errors, []);
await browser.close();
site.close?.();
console.log('battle screen: ok');
process.exit(0);
