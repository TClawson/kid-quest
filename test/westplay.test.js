// The Wild West's twists in the visitor games: dust devils (keepy-uppy), tumbleweeds (hockey),
// prairie dogs (football) and the geyser at the fishing river.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCCER_TWISTS, HOCKEY_TWISTS, FOOTBALL_TWISTS, FISHING_EVENTS } from '../js/mapplay.js';

// the games draw their buddies on canvases: a do-nothing one is enough here
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'canvas' ? { width: 1, height: 1 } : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d }) };
const kid = { buddy: { species: 'fox', outfit: {} }, name: 'Sam', gear: { soccer: 1, hockey: 1, football: 1 } };
const visitor = { buddy: { species: 'bear', outfit: {} }, name: 'Max', gear: { soccer: 1, hockey: 1, football: 1 } };

test('the Wild West has a twist in every game, from things the game knows how to do', () => {
  assert.equal(SOCCER_TWISTS['bg-west'].name, 'Dust devils');
  assert.ok(SOCCER_TWISTS['bg-west'].devil.beat <= 1.25, 'never much floatier');
  assert.equal(HOCKEY_TWISTS['bg-west'].name, 'Tumbleweeds');
  assert.equal(FOOTBALL_TWISTS['bg-west'].name, 'Prairie dogs');
  assert.equal(FISHING_EVENTS['bg-west'].kind, 'burst');
  assert.equal(FISHING_EVENTS['bg-west'].look, 'geyser');
});

test('keepy-uppy: every 7 kicks a dust devil carries the ball sideways, and a Perfect on it is +1', async () => {
  const { Play } = await import('../js/play.js');
  const g = new Play({ W: 213, H: 120, kind: 'soccer', map: 'bg-west', seed: 3, kid, visitor });
  g.tap(g.W / 2, g.H / 2);
  let devils = 0; let bonus = 0;
  for (let i = 0; i < 60 * 60 && g.phase === 'play' && g.count < 30; i += 1) {
    const b = g.ball;
    if (b.state === 'air' && g.t >= b.contact - 1 / 120) {
      const k = b.to; k.x = k.tx; k.y = k.ty; // the buddy is right there
      const who = g.want || k; // and the kick goes to the buddy that was called
      const before = g.count; const wasDevil = b.devil;
      g.tap(who.x, who.y - 10);
      if (wasDevil) { devils += 1; bonus += g.count - before - 1; }
      if (g.ball.devil) assert.ok(g.devil, 'the dust devil shows');
    }
    g.step(1 / 60);
  }
  assert.ok(g.count >= 30, `kept it up (${g.count})`);
  assert.ok(devils >= 3, `dust devils came (${devils})`);
  assert.ok(bonus >= devils, 'a Perfect on a dust devil ball is +1');
});

test('keepy-uppy: the dust devil blows the ball off its usual spot, but never off the field', async () => {
  const { Play } = await import('../js/play.js');
  const g = new Play({ W: 213, H: 120, kind: 'soccer', map: 'bg-west', seed: 8, kid, visitor });
  g.tap(g.W / 2, g.H / 2);
  g.count = g.devilAt; g.wob = 0;
  const to = g.ball.to; g.ball.state = 'air';
  g.kick(g.other(to), to, 'perfect', 0);
  assert.ok(g.ball.devil);
  const bd = g.bounds;
  assert.ok(g.ball.tx >= bd.x0 + 4 && g.ball.tx <= bd.x1 - 4);
  assert.ok(Math.abs(g.ball.tx - to.home[0]) >= 10, 'blown sideways');
  assert.equal(g.devilAt, g.count + SOCCER_TWISTS['bg-west'].devil.every);
});

test('hockey: tumbleweeds roll across the salt flat and bump the puck, even off a stick', async () => {
  const { Hockey } = await import('../js/hockey.js');
  const g = new Hockey({ W: 213, H: 120, map: 'bg-west', seed: 4, kid, visitor });
  assert.equal(g.look.rink.name, 'the salt flat');
  for (let i = 0; i < 60 * 4 && !g.weeds.length; i += 1) g.step(1 / 60);
  assert.equal(g.weeds.length, 1, 'a tumbleweed blows in');
  const w = g.weeds[0];
  assert.ok(w.vy > 0, 'rolling down across the rink');
  // a loose puck in its way
  const pk = g.puck; pk.owner = null; pk.x = w.x; pk.y = w.y + 3; pk.vx = 0; pk.vy = 0; w.ph = -g.t * 6; // at the bottom of a hop
  g.weedBump(pk);
  assert.ok(Math.hypot(pk.vx, pk.vy) > 50, 'bumped along');
  // on a stick: knocked loose
  w.hitAt = -9; pk.owner = g.kid; pk.x = w.x; pk.y = w.y;
  g.weedBump(pk);
  assert.equal(pk.owner, null);
  assert.ok(g.kid.noPick > g.t);
  // and it rolls away off the rink
  for (let i = 0; i < 60 * 8; i += 1) g.stepWeeds(1 / 60);
  assert.ok(g.weeds.every((x) => x !== w));
});

test('football: prairie dog holes, a dog pops up when the ball comes down near it, and a drop that hits it bounces', async () => {
  const { Football, DOG } = await import('../js/football.js');
  const g = new Football({ W: 213, H: 120, map: 'bg-west', seed: 6, kid, visitor });
  g.tap(1, 1);
  const holes = g.things.filter((o) => o.kind === 'hole');
  assert.equal(holes.length, FOOTBALL_TWISTS['bg-west'].dogs);
  const d = g.down; const b = g.ball; const o = holes[0];
  // a throw coming down right by the first hole, with nobody there to catch it
  d.route = 'medium'; d.zone = 'yellow'; d.stage = 'air'; d.catchAt = g.t + 0.3; d.tried = true; d.tap = 'late';
  b.state = 'air'; b.x0 = g.qbX; b.y0 = g.cy; b.h0 = 9; b.t0 = g.t; b.T = 0.3; b.tx = o.x + 3; b.ty = o.y; b.vh = 0;
  o.phase = DOG.up + 0.5 - (g.t % DOG.every); // its own clock has it down
  d.catcher.x = o.x + 60; d.catcher.y = o.y;
  g.stepDogs();
  assert.ok(g.dogUp(o), 'pops up to look');
  g.land();
  assert.equal(d.bounced, true, 'Bonk!');
  assert.equal(d.stage, 'air', 'still in the air: one more try');
  assert.ok(b.tx > o.x + 3 && b.tx - (o.x + 3) <= DOG.hop + 0.01, 'bounced toward the catcher');
  // only once a play
  g.land();
  assert.equal(d.stage, 'result');
});

test('fishing: the geyser bursts and a few fish come with it', async () => {
  const { Fishing } = await import('../js/fishing.js');
  const g = Object.create(Fishing.prototype); // the river's own picture needs a real canvas: only its event is tested here
  Object.assign(g, { ev: FISHING_EVENTS['bg-west'], t: 0, left: 90, evAt: 0, bankX: 30, surface: 50, H: 120, W: 400, Z: 2, camX: 0, fieldW: 213, leftLimit: 20, pops: [], arrivals: [], spot: { special: { id: 'pikeminnow' } }, r: () => 0.5, pickKind: () => 'bluegill', splash: () => {} });
  g.resetEvent(); g.evAt = 0;
  for (let i = 0; i < 60 * 5 && !(g.event && g.event.spawned); i += 1) { g.t += 1 / 60; g.left -= 1 / 60; g.stepEvent(1 / 60); }
  assert.ok(g.event?.spawned, 'the geyser blew');
  assert.equal(g.arrivals.length, 3, 'three fish come with it');
  assert.equal(g.arrivals[0][1], 'special', 'the river\'s own rare fish first');
  g.drawEvent(ctx2d); // draws without trouble
});
