// The Florida Keys' twists in the visitor games: the hungry pelican (keepy-uppy), falling iguanas
// (hockey), bossy roosters (football), hammocks (tag) and the pie truck at the Old Bridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOCCER_TWISTS, HOCKEY_TWISTS, FOOTBALL_TWISTS, FISHING_EVENTS } from '../js/mapplay.js';

// the games draw their buddies on canvases: a do-nothing one is enough here
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'canvas' ? { width: 1, height: 1 } : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d }) };
const kid = { buddy: { species: 'fox', outfit: {} }, name: 'Sam', gear: { soccer: 1, hockey: 1, football: 1 } };
const visitor = { buddy: { species: 'bear', outfit: {} }, name: 'Max', gear: { soccer: 1, hockey: 1, football: 1 } };

test('keepy-uppy: a pelican gulps the ball and spits it out where the buddy can still get it; a Perfect is +1', async () => {
  const { Play } = await import('../js/play.js');
  let gulps = 0; let bonus = 0; let reached = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const g = new Play({ W: 213, H: 120, kind: 'soccer', map: 'bg-keys', seed, kid, visitor });
    g.tap(g.W / 2, g.H / 2);
    for (let i = 0; i < 60 * 90 && g.phase === 'play' && g.count < 60; i += 1) {
      const b = g.ball;
      if (b.state === 'air' && g.t >= b.contact - 1 / 120) {
        const k = b.to; const was = b.gulp; const before = g.count;
        const bd = g.bounds;
        if (was) {
          gulps += 1;
          assert.ok(g.gulp.spat != null, 'spat out before it comes down');
          assert.ok(b.tx >= bd.x0 + 4 && b.tx <= bd.x1 - 4, 'on the field');
          if (Math.hypot(k.x - k.tx, k.y - k.ty) < 6) reached += 1; // it ran there by itself
        }
        k.x = k.tx; k.y = k.ty;
        const who = g.want || k; g.tap(who.x, who.y - 10);
        if (was) bonus += g.count - before - 1;
      }
      g.step(1 / 60);
    }
    assert.ok(g.count >= 60, `seed ${seed}: kept it up (${g.count})`);
  }
  assert.ok(gulps >= 40, `pelicans came (${gulps})`);
  assert.ok(bonus >= gulps, 'a Perfect on a fishy ball is +1');
  assert.ok(reached >= gulps * 0.95, `the buddy gets there in time (${reached} of ${gulps})`);
  assert.ok(SOCCER_TWISTS['bg-keys'].gulp.beat <= 1.25, 'never much floatier');
});

test('hockey: an iguana lands stiff on the dock, whacks the puck, wakes up and runs off', async () => {
  const { Hockey } = await import('../js/hockey.js');
  const tw = HOCKEY_TWISTS['bg-keys'].iguana;
  const g = new Hockey({ W: 213, H: 120, map: 'bg-keys', seed: 4, kid, visitor });
  assert.equal(g.look.rink.name, 'the old boat dock');
  for (let i = 0; i < 60 * 8 && !g.iguana; i += 1) { g.t += 1 / 60; g.stepIguana(1 / 60); }
  const o = g.iguana; assert.ok(o, 'one is on its way');
  const pk = g.puck; pk.lob = null; pk.owner = g.kid; pk.x = o.x + 2; pk.y = o.y; pk.vx = 0; pk.vy = 0;
  g.iguanaWhack(pk);
  assert.equal(pk.owner, g.kid, 'only a shadow yet: no whack');
  g.t = o.land; g.stepIguana(1 / 60); g.iguanaWhack(pk);
  assert.equal(pk.owner, null, 'off the stick');
  assert.ok(Math.abs(Math.hypot(pk.vx, pk.vy) - tw.whack) < 1);
  for (let i = 0; i < 60 * 12 && g.iguana === o; i += 1) { g.t += 1 / 60; g.stepIguana(1 / 60); }
  assert.notEqual(g.iguana, o, 'it woke up and ran off');
});

test('football: a bumped rooster chases the runner, who speeds up, and only once per chase', async () => {
  const { Football } = await import('../js/football.js');
  const g = new Football({ W: 213, H: 120, map: 'bg-keys', seed: 6, kid, visitor });
  g.tap(1, 1);
  const birds = g.things.filter((o) => o.kind === 'rooster');
  assert.equal(birds.length, FOOTBALL_TWISTS['bg-keys'].roosters);
  const p = g.down.catcher; const o = birds[0];
  p.boostUntil = 0; p.x = o.x; p.y = o.y;
  const plain = { ...p, x: -99, boostUntil: 0 }; g.footing(plain);
  g.footing(p);
  assert.ok(Math.abs(p.speed / plain.speed - FOOTBALL_TWISTS['bg-keys'].boost) < 0.01, 'faster');
  assert.equal(o.after, p);
  const mad = o.mad; g.footing(p); assert.equal(o.mad, mad);
  p.x += 40; const far = Math.abs(p.x - o.x);
  for (let i = 0; i < 30; i += 1) { g.t += 1 / 60; g.stepRoosters(1 / 60); }
  assert.ok(Math.abs(p.x - o.x) < far, 'after the runner');
  for (let i = 0; i < 60 * 20; i += 1) { g.t += 1 / 60; g.stepRoosters(1 / 60); }
  for (const b of birds) assert.ok(b.y >= g.f.y0 && b.y <= g.f.y1, 'they stay on the field');
});

test('tag: a hammock holds a buddy a moment, then flings it on the way it was running', async () => {
  const { Play } = await import('../js/play.js');
  const { HAMMOCK } = await import('../js/fieldlooks.js');
  const { levelTricks } = await import('../js/tagfun.js');
  const { rng } = await import('../js/play.js');
  const g = new Play({ W: 213, H: 133, kind: 'tag', seed: 5, map: 'bg-keys', kid, visitor: { ...visitor, personality: 'sneaky' } });
  g.tap(g.vis.x, g.vis.y - 10);
  let f = g.fun.feats.find((q) => q.kind === 'hammock');
  if (!f) { f = levelTricks('bg-keys', 3, g.camX || 0, 213, 48, 129, rng(3), [])[0]; g.fun.feats.push(f); }
  assert.ok(f, 'a hammock');
  g.vis.x = f.x + 90; g.vis.y = f.y;
  Object.assign(g.kid, { x: f.x, y: f.y, vx: 0, vy: 0, pad: 0, iced: 0 }); g.kid.goTo(f.x + 60, f.y);
  g.fun.after(1 / 60);
  assert.ok(g.kid.swing, 'in it goes');
  const x0 = f.x; let t = 0;
  while (g.kid.swing && t < 2) { g.step(1 / 60); t += 1 / 60; }
  assert.ok(Math.abs(t - HAMMOCK.hold) < 0.1, `held for a moment (${t})`);
  assert.ok(g.kid.launch, 'flung');
  assert.ok(g.kid.launch.tx > x0 + 20, 'the way it was running');
});

test('fishing: the pie truck drops pies at the Old Bridge and the fish come', async () => {
  const { Fishing, SPOTS } = await import('../js/fishing.js');
  const ev = FISHING_EVENTS['bg-keys'];
  assert.equal(ev.look, 'pies'); assert.equal(SPOTS['bg-keys'].name, 'Old Bridge');
  const g = Object.create(Fishing.prototype); // the picture needs a real canvas: only its event is tested here
  Object.assign(g, { ev, t: 0, left: 90, evAt: 0, bankX: 30, surface: 50, H: 120, W: 400, Z: 2, camX: 0, fieldW: 213, leftLimit: 20, pops: [], arrivals: [], spot: SPOTS['bg-keys'], r: () => 0.5, pickKind: () => 'bluegill', splash: () => {} });
  g.resetEvent(); g.evAt = 0;
  for (let i = 0; i < 60 * 3; i += 1) { g.t += 1 / 60; g.left -= 1 / 60; g.stepEvent(1 / 60); }
  assert.ok(g.event, 'the pies are in the water');
  g.drawEvent(ctx2d); // draws without trouble
});
