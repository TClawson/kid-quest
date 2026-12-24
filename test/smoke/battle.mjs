// The battle screen of the two tabletop games (js/battle.js) in the real app, at the buddy
// station's size (1280 x 720). The table is the game: after the setup the screen shows no board. The test
// is the kid at the table: it says where a figure went, tells the dice, and reads where everybody is from
// the battle kept on the device. From the guide shelf: only made figures can be picked; a Portal Skirmish
// between two kids (a figure steps on, a wrong hex is refused, a shot and its saves are told, Undo, a
// reload, Fix a spot, each new hero's and Specialist's own move); turns against the robot; a whole
// Starboard game, where only "All done" writes the records, once; Starboard against the robot. At the
// end the setup, the map and a turn on upright screens.
// Nothing here waits a fixed time: the robot decides what comes next, so the test looks and answers.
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
import * as SB from '../../js/starboard.js';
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

// Ava has made five squads but for one hero (the castle's Wingbow is still being printed); Ben only some
const made = (list) => Object.fromEntries(list.map((id, i) => [`m${i}`, { r: id, p: 'x', d: '2026-12-21', s: id === 'castle-wingbow' ? 'yes' : 'printed', pd: '2026-12-22' }]));
const all = Object.values(SQUAD_JOBS).flatMap((q) => Object.values(q));
s.kids[0].craft = { made: made(all.filter((id) => id !== 'ranger-hero')) };
s.kids[1].craft = { made: made(['ranger-rifleman', 'ranger-heavy', 'ranger-veteran', 'ranger-sharpshooter', 'ranger-engineer']) };
s.kids.push({ ...structuredClone(s.kids[1]), id: 'kid_cy', name: 'Cy', craft: {} });
s.kids.push({ ...structuredClone(s.kids[1]), id: 'kid_dee', name: 'Dee', craft: { made: { m0: { r: 'castle-wingbow', p: 'x', d: '2026-12-21', s: 'printed', pd: '2026-12-22' } } } });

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
/** Says a hex or a square: its letter, then its number. */
const say = async (place) => { await press(`letter:${place[0]}`); await press(`number:${place[1]}`); };
/** Tells every roll a shot asks for (good: how many were good enough) until nothing more is asked. */
async function tell(good = 1) {
  let n = 0;
  for (let i = 0; i < 300; i += 1) {
    if (await has('keepit:')) await press('keepit:');
    else if (await page.locator('[data-b^="count:"]').count()) { n += 1; await press(`count:${Math.min(good, await page.locator('[data-b^="count:"]').count() - 1)}`); }
    else if (await page.locator('.bt-panel button').count()) return n;
    await page.waitForTimeout(100);
  }
  throw new Error('the shot never ended');
}
const noBoard = async (why) => { assert.equal(await page.locator('.bt-map').count(), 0, why); assert.equal(await page.locator('.bt-at').count(), 0, why); };
/** The words the screen shows now. */
const words = () => page.textContent('.bt-panel');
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
assert.ok(await page.locator('.bt-side.s0 [data-b="who:0:kid_ava"].on').count(), 'whoever opened it sits down');
await press('who:1:kid_cy');
const tiles = (i) => page.evaluate((x) => [...document.querySelectorAll(`.bt-side.s${x} .bt-fig`)].map((f) => [f.dataset.b.split(':')[2], f.querySelector('small').textContent]), i);
await press('squad:1:rangers');
assert.equal((await tiles(1)).filter((x) => x[1] === 'paper').length, 6, 'no figures made: paper ones of the first two clans');
assert.equal(await page.locator('.bt-side.s1 .bt-fig.on').count(), 5, 'ready to play');
assert.equal(await has('start:'), 1);
await press('squad:1:castle');
assert.match(await page.textContent('.bt-foot'), /Cy hasn’t made any Castle Guard yet. The Star Rangers and the Ember Clan can play with paper figures/);
assert.equal(await has('start:'), 0);
await press('who:1:kid_dee');
assert.deepEqual(await tiles(1), [['ranger-hero', 'paper'], ['ranger-veteran', 'paper'], ['ranger-rifleman', 'paper'], ['ranger-heavy', 'paper'], ['castle-wingbow', 'Sharpshooter ★'], ['ranger-engineer', 'paper']], 'one figure of a newer clan: paper Star Rangers fill the rest');
await shot('1-mixed');
await press('start:');
assert.deepEqual((await battle()).figs.filter((x) => x.side === 1 && !x.paper).map((x) => x.r), ['castle-wingbow'], 'only the made one keeps a record');
await page.waitForSelector('.bt-map');
await press('menu:'); await press('quit:'); await press('quit2:');
await page.waitForSelector('.bt-setup');
await press('who:1:kid_ben');
await press('squad:1:ember');
assert.equal(await has('start:'), 1, 'the Ember Clan too');
await press('squad:1:rangers');
await press('squad:0:castle');
assert.equal(await has('fig:0:castle-wingbow'), 1, 'one that is being printed can');
await press('squad:0:ember');
await shot('1-setup');
await press('start:');
await page.waitForSelector('.bt-map');
const map1 = JSON.stringify((await battle()).map);
await press('newmap:');
assert.notEqual(JSON.stringify((await battle()).map), map1, 'another map');
await press('undo:');
assert.equal(JSON.stringify((await battle()).map), map1);
await shot('1-map-to-build');
await press('built:');
await shot('1-mission-die');
await press('mpick:0');
await shot('1-mission');
await press('mgo:');
await noBoard('the board leaves the screen when the battle starts');
await shot('2-who-first');
await press('told:1');
const mine = () => page.waitForFunction(() => /tap the figure that goes now/.test(document.querySelector('.bt-panel')?.textContent || ''));
await mine();
let b = await battle();
assert.equal(b.side, 1, 'the side that rolled higher');
// a figure steps on: the kid moves it and says the hex; a wrong one is refused with the reason
await press('tap:11');
await shot('2-turn');
await press('go:');
b = await battle();
R.pick(b, '11');
const line = b.figs.find((x) => x.id === '11');
const onto = R.reach(b)[0].id;
const deep = R.board(b).list.find((c) => c.kind !== 'rock' && R.whyNotThere(b, c.id) === 'edge').id;
await say(deep);
assert.match(await words(), /too far in/);
await shot('2-wrong-hex');
assert.equal((await battle()).figs.find((x) => x.id === '11').at, null);
await say(onto);
b = await battle();
assert.equal(b.figs.find((x) => x.id === '11').at, onto, 'it stands where the kid said');
assert.equal(b.turn.left, 1);
await noBoard('and the screen does not show where');
// the paused battle, with an enemy two hexes away and another out of reach
const cells = R.board(b).list.filter((c) => c.kind !== 'rock');
const f = b.figs.find((x) => x.id === '11'); const enemy = b.figs.find((x) => x.id === '01');
enemy.at = cells.find((c) => { enemy.at = c.id; return c.id !== f.at && R.sight(b, f, enemy)?.range === 1; }).id;
await restart(b);
assert.equal((await battle()).mission, 'sparks', 'a reload finds the battle where it stopped');
await press('aim:');
await press('tap:03');
assert.match(await words(), /not on the map/);
await press('tap:01');
assert.match(await words(), /2 hexes away/, 'the screen counts the hexes itself');
assert.equal(await page.locator('[data-b^="count:"]').count(), 5, 'none to all four dice (it moved: Charge)');
await shot('2-shot');
await press('count:2');
await page.waitForFunction(() => /to save/.test(document.querySelector('.bt-panel')?.textContent || ''));
await shot('3-roll-to-save');
await press('count:1');
await tell();
b = await battle();
assert.equal(b.figs.find((x) => x.id === '01').hits, 1, 'two hits, one saved');
await shot('4-after-the-shot');
await press('undo:');
await page.waitForFunction(() => !/to save/.test(document.querySelector('.bt-panel')?.textContent || ''));
assert.deepEqual((await battle()).figs.find((x) => x.id === '01'), enemy, 'Undo takes the whole shot back');
// Fix a spot: the screen had a figure wrong; whoever it thought was there is asked for next
await press('menu:');
await press('fix:');
await press('tap:11');
await shot('4-fix-a-spot');
await say(enemy.at);
assert.match(await words(), /thought it was there/);
await press('beside:');
b = await battle();
assert.deepEqual([b.figs.find((x) => x.id === '11').at, b.figs.find((x) => x.id === '01').at, b.turn.left], [enemy.at, null, 1], 'both stand right, and it cost nothing');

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
assert.match(await words(), /friend on that the tree lifts/);
await say('D2');
await shot('4-lifting-tree');
await press('end:');
b = await battle();
assert.equal(b.figs.find((x) => x.id === '05').lift, 'D2');
// a shot from up in the tree; when both actions are spent it may still slip one hex away
b.side = 0; b.turn = null; b.figs.find((x) => x.id === '02').done = false;
await restart(b);
await press('tap:02');
await press(`tap:${boss.id}`);
assert.match(await words(), /roll 4 dice/);
assert.match(await words(), /Up in the tree: 1 more/);
await tell(0);
await press('go:');
b = await battle();
await say(R.reach(b)[0].id);
assert.match(await words(), /slip away/);
await shot('4-slip-away');
// the Glassbinder's doors, then the dragon's fire
b.side = 1; b.turn = null; man('spec', 'F1', 1); for (const x of b.figs) x.done = false;
await restart(b);
await press('tap:15');
await press('job:');
b = await battle(); R.pick(b, '15');
await say(R.jobHexes(b)[0].id);
assert.ok((await battle()).figs.find((x) => x.id === '15').door);
await shot('4-two-doors');
b.figs.find((x) => x.side === 1 && x.job === 'spec').at = null;
const way = L.cells.E1.near.find((c) => c.kind !== 'rock' && !R.standsOn(b, c.id));
man('heavy', way.id);
await restart(b);
await press('tap:10');
await press('job:');
await say(way.id);
assert.match(await words(), /Dragon fire hits/i);
assert.ok(await tell(3) >= 2, 'its dice, then the saves');
b = await battle();
assert.ok(b.figs.find((x) => x.id === '10').used.job, 'once a game');
await press('menu:');
await press('quit:');
await press('quit2:');
await page.waitForSelector('.bt-setup');

// ---- against the robot: it says what to move, the kid only confirms ----
await press('who:0:kid_ava');
await press('robot:1');
assert.equal(await has('robot:0'), 0, 'somebody has to play');
assert.deepEqual(await page.evaluate(() => [0, 1].map((i) => document.querySelectorAll(`.bt-side.s${i} .bt-fig.on`).length)), [5, 5], 'the robot brings the same jobs');
await press('level:1:hard');
await press('start:');
await press('built:');
await press('mpick:3');
await press('mgo:');
await press('told:1');
let orders = 0; let asked = 0;
for (let i = 0; i < 900 && orders < 14; i += 1) {
  await noBoard('no board while the robot plays');
  if (await has('obey:')) {
    const w = await page.textContent('.bt-panel .bt-ask');
    if (!orders) { assert.match(w, /^Put the .+ on [A-G][1-7]\.$/, 'its first figure steps on'); await shot('4-robot'); }
    const was = JSON.stringify(await battle());
    await press('obey:');
    orders += 1;
    if (/^(Put|Move)/.test(w)) assert.notEqual(JSON.stringify(await battle()), was);
  } else if (await has('keepit:')) await press('keepit:');
  else if (await has('count:1')) { if (/robot/.test(await words()) && !asked) { asked = 1; await shot('4-robot-shoots'); } await press('count:1'); orders += 1; }
  else if (await has('told:0')) await press('told:0');
  else if (await has('told:3')) { await shot('4-weather'); await press('told:3'); }
  else if (await has('go:') && (b = await battle()).turn?.left > 0 && R.reach(b).length) { await press('go:'); await say(R.reach(b).at(-1).id); }
  else if (await has('end:')) await press('end:');
  else if (await page.locator('.bt-fig.to-up').count()) await page.locator('.bt-fig.to-up').first().click();
  else await page.waitForTimeout(100);
}
assert.ok(orders >= 14, 'the robot keeps playing');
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
await press('squad:0:rangers');
await press('robot:1');
await press('level:1:easy');
assert.match(await page.textContent('.bt-side.s0 .bt-fig:first-child'), /paper/, 'a hero not made yet is a paper one');
await shot('6-setup');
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
await noBoard('the board leaves the screen when the game starts');
await press('tap:03');
await shot('6-say-the-square');
await say('H8');
assert.match(await words(), /can’t go to H8/);
await press('back:');
let told = 0;
for (let i = 0; i < 400 && told < 4 && (await battle())?.phase === 'turn'; i += 1) {
  if (await has('obey:')) {
    assert.match(await page.textContent('.bt-panel .bt-ask'), /[A-H][1-8]/, 'it names the squares');
    await noBoard('it only says them');
    if (!told) await shot('6-robot-move');
    const n = (await battle()).moves;
    await press('obey:');
    const b = await battle();
    // (now and then, 1 or 2 battles in 100, the robot takes the hero this early: a winning move ends the battle, and no next turn is counted)
    assert.equal(b.moves, b.phase === 'over' ? n : n + 1);
    told += 1;
  } else if (await page.locator('.bt-fig.to-up').count()) {
    b = await battle();
    const p = SB.positionOf(b);
    const list = SB.moves(p); const m = list[(i * 7) % list.length];
    await press(`tap:${SB.figAt(b, m.i).id}`);
    for (const s1 of SB.tapsOf(p, m)) if (!(await has('stop:')) || m.via) await say(SB.squareName(s1));
    if (await has('stop:')) await press('stop:');
  } else await page.waitForTimeout(100);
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
await press('built:'); await press('mpick:1'); await press('mgo:'); await press('told:0');
await page.waitForSelector('.bt-fig.to-up');
await page.locator('.bt-fig.to-up').first().click();
await press('go:');
await shot('8-phone-say-the-hex');
await press('letter:G');
assert.ok(await page.evaluate(() => document.querySelector('.bt-pad').getBoundingClientRect().right <= window.innerWidth), 'every letter and number is on the screen');

assert.deepEqual(errors, []);
await browser.close();
site.close?.();
console.log('battle screen: ok');
process.exit(0);
