// Zion Canyon's twists in the visitor games: the canyon's echo (keepy-uppy), goblin rocks that
// move when you look away (hockey), springy slickrock domes (football), the ducks' raft at the
// fishing river, and the wash that floods (tag).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCCER_TWISTS, HOCKEY_TWISTS, FOOTBALL_TWISTS, FISHING_EVENTS } from '../js/mapplay.js';
import { WASH, washState, levelTricks } from '../js/tagfun.js';

// the games draw their buddies on canvases: a do-nothing one is enough here
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'canvas' ? { width: 1, height: 1 } : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d }) };
const kid = { buddy: { species: 'fox', outfit: {} }, name: 'Sam', gear: { soccer: 1, hockey: 1, football: 1 } };
const visitor = { buddy: { species: 'bear', outfit: {} }, name: 'Max', gear: { soccer: 1, hockey: 1, football: 1 } };
const dt = 1 / 60;

/** Keep the ball up: every kick on time; `echo(g, a)` may tap the echo as it lands. */
async function rally(kicks, echo) {
  const { Play } = await import('../js/play.js');
  const g = new Play({ W: 213, H: 120, kind: 'soccer', map: 'bg-zion', seed: 3, kid, visitor });
  g.tap(g.W / 2, g.H / 2);
  for (let i = 0; i < 60 * 90 && g.phase === 'play' && g.count < kicks; i += 1) {
    const b = g.ball;
    if (b.state === 'air' && g.t >= b.contact - dt / 2) { const k = b.to; k.x = k.tx; k.y = k.ty; const who = g.want || k; g.tap(who.x, who.y - 10); }
    if (g.echo && !g.echo.got && g.t >= g.echo.land - dt / 2) echo(g, g.echo);
    g.step(dt);
  }
  return g;
}

test('keepy-uppy: the canyon echoes a kick, a tap as the echo lands is +2, and missing it costs nothing', async () => {
  let got = 0; let worth = 0;
  const g = await rally(40, (p, a) => { const before = p.count; p.tap(a.tx, a.ty); if (a.got) { got += 1; worth += p.count - before; } });
  assert.ok(g.count >= 40, `kept it up (${g.count})`);
  assert.ok(got >= 2, `echoes caught (${got})`);
  assert.equal(worth, got * SOCCER_TWISTS['bg-zion'].echo.plus);
  let came = 0; let last = null;
  const quiet = await rally(30, (p, a) => { if (a !== last) { last = a; came += 1; } });
  assert.ok(quiet.count >= 30 && came >= 2, 'echoes left alone just fade');
});

test('hockey: a goblin rock holds still while you look at it, creeps up when you do not, and bounces the puck', async () => {
  const { Hockey } = await import('../js/hockey.js');
  const g = new Hockey({ W: 213, H: 120, map: 'bg-zion', seed: 4, kid, visitor });
  assert.equal(g.look.rink.name, 'the polished slickrock');
  const tw = HOCKEY_TWISTS['bg-zion'].goblins; const rocks = g.things.filter((o) => o.kind === 'goblin');
  assert.equal(rocks.length, tw.n);
  const o = rocks[1]; g.phase = 'play'; g.dropAt = -1; g.t = 1; g.vis.x = g.goalL + 20;
  g.puck.owner = null; g.puck.x = o.x + 30; g.puck.y = o.y;
  g.kid.x = o.x - 40; g.kid.y = o.y; g.kid.face = 1;
  const at = [o.x, o.y];
  for (let i = 0; i < 90; i += 1) { g.t += dt; g.stepGoblins(dt); }
  assert.deepEqual([o.x, o.y], at, 'watched: only a rock'); assert.equal(o.open, 0);
  g.kid.face = -1;
  for (let i = 0; i < 60 * 9; i += 1) { g.t += dt; g.stepGoblins(dt); }
  assert.ok(o.open === 1 && o.x > at[0] + 10, 'looked away: eyes open, and creeping to the puck');
  assert.ok(Math.hypot(o.x - o.hx, o.y - o.hy) <= tw.roam + 0.01, 'never far from its place');
  // the puck runs into it
  const pk = g.puck; Object.assign(pk, { owner: null, x: o.x - 5, y: o.y, vx: 100, vy: 0 });
  g.goblinBonk(pk); assert.ok(pk.vx < 0, 'bounced back');
  // an awake one knocks it off a stick; a rock that is only a rock does not
  o.hitAt = -9; Object.assign(pk, { owner: g.kid, x: o.x, y: o.y - 2, vx: 0, vy: 0 });
  o.open = 0; g.goblinBonk(pk); assert.equal(pk.owner, g.kid);
  o.open = 1; g.goblinBonk(pk); assert.equal(pk.owner, null); assert.ok(g.kid.noPick > g.t);
});

test('football: a slickrock dome springs a runner up, and a catch up there is worth extra', async () => {
  const { Football } = await import('../js/football.js');
  const tw = FOOTBALL_TWISTS['bg-zion'].domes;
  for (let seed = 1; seed <= 8; seed += 1) {
    const g = new Football({ W: 213, H: 120, map: 'bg-zion', seed, kid, visitor });
    g.tap(1, 1);
    const domes = g.things.filter((o) => o.kind === 'dome');
    assert.ok(domes.length >= 1 && domes.length <= tw.n, `seed ${seed}: domes on the field (${domes.length})`);
  }
  const g = new Football({ W: 213, H: 120, map: 'bg-zion', seed: 6, kid, visitor });
  g.tap(1, 1);
  const o = g.things.find((q) => q.kind === 'dome'); const p = g.down.catcher;
  p.x = o.x; p.y = o.y; p.run = 0; g.footing(p); assert.ok(!g.sprung(p), 'standing on it does nothing');
  p.run = 1; g.footing(p); assert.ok(g.sprung(p), 'Boing!');
  const catchIt = (up) => { const f = new Football({ W: 213, H: 120, map: 'bg-zion', seed: 6, kid, visitor }); f.tap(1, 1); f.down.route = 'short'; f.down.zone = 'yellow'; if (up) f.down.catcher.springAt = f.t; const s = f.score; f.result(true, 'Catch!'); return f.score - s; };
  assert.equal(catchIt(true) - catchIt(false), tw.plus);
  g.t += tw.up + 0.01; assert.ok(!g.sprung(p), 'and down again');
});

test('tag: the wash is dry, then rumbles, then floods and carries off whoever is in it', async () => {
  const { Play } = await import('../js/play.js');
  assert.equal(washState(0), 'dry'); assert.equal(washState(WASH.dry + 0.1), 'warn'); assert.equal(washState(WASH.dry + WASH.warn + 0.1), 'flood');
  assert.equal(washState(WASH.dry + WASH.warn + WASH.flood + 0.1), 'dry');
  assert.ok(WASH.warn >= 1.5, 'time enough for a little kid to get out');
  assert.equal(levelTricks('bg-zion', 2, 0, 213, 40, 110, () => 0.5).filter((f) => f.kind === 'wash').length, 1);
  const g = new Play({ W: 213, H: 120, kind: 'tag', map: 'bg-zion', seed: 3, kid, visitor });
  g.tap(g.vis.x, g.vis.y - 10); g.step(dt);
  assert.equal(g.phase, 'play');
  const f = g.fun.feats.find((q) => q.kind === 'wash'); assert.ok(f, 'the wash is on the field');
  const ride = (state, y) => { while (washState(g.t) !== state) g.t += dt; Object.assign(g.kid, { x: 60, y }); g.kid.goTo(60, y); for (let i = 0; i < 12; i += 1) { g.t += dt; g.fun.after(dt); } return g.kid.x - 60; };
  assert.equal(ride('dry', f.y), 0);
  assert.ok(ride('flood', f.y) > 10, 'swept along'); g.t += WASH.flood;
  assert.equal(ride('flood', f.y + f.ry + 6), 0, 'safe on the bank');
});

test('fishing: the ducks drift by on their raft and the fish gather in its shade', async () => {
  const { Fishing } = await import('../js/fishing.js');
  const ev = FISHING_EVENTS['bg-zion']; assert.equal(ev.kind, 'spot'); assert.equal(ev.look, 'raft');
  const g = Object.create(Fishing.prototype); // the river's own picture needs a real canvas: only its event is tested here
  Object.assign(g, { ev, t: 0, left: 90, evAt: 0, bankX: 30, surface: 50, H: 120, W: 400, Z: 2, camX: 0, fieldW: 213, leftLimit: 20, pops: [], arrivals: [], fish: [], spot: { special: { id: 'x' } }, r: () => 0.5, pickKind: () => 'bluegill', splash: () => {} });
  g.resetEvent(); g.evAt = 0;
  for (let i = 0; i < 60 * 4 && !g.event; i += 1) { g.t += dt; g.left -= dt; g.stepEvent(dt); }
  assert.ok(g.event, 'the raft comes'); const x = g.event.x;
  for (let i = 0; i < 60 * 6; i += 1) { g.t += dt; g.stepEvent(dt); }
  assert.notEqual(g.event.x, x, 'drifting along');
  g.drawEvent(ctx2d); // draws without trouble
});
