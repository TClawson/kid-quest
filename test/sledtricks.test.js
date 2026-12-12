// Jump tricks in the sled (Treasure hill) (Taylor 2026-12-12): a spin or a backflip in
// the air, and a short speed boost for landing it.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, fillRect() {}, drawImage() {} }) }) };
const { Sledding, SPIN_TIME } = await import('../js/sledding.js');

const kid = { name: 'A', buddy: {}, gear: { sled: 1 } };
const visitor = { name: 'B', buddy: {}, gear: {} };
/** A sled on a clear hill, already going, flat out on the ground. */
function sledding(tier = 1) {
  const g = new Sledding({ W: 213, H: 133, map: 'bg-meadow', seed: 3, day: '2026-12-08', season: 'winter', chase: false, kid: { ...kid, gear: { sled: tier } }, visitor });
  g.hazards.length = 0; g.gaps.length = 0; g.ramps = g.ramps.filter((p) => p.big); g.ledges.length = 0; g.finds.length = 0;
  g.tap(); g.release();
  for (let i = 0; i < 90; i += 1) g.step(1 / 60);
  while (!g.rider.on) g.step(1 / 60);
  return g;
}
const step = (g, secs) => { for (let i = 0; i < Math.round(secs * 60); i += 1) g.step(1 / 60); };
const untilLanded = (g) => { for (let i = 0; i < 600 && !g.rider.on; i += 1) g.step(1 / 60); };

test('sled: a quick tap in the air is a spin, landed with a boost and points', () => {
  const g = sledding(); const R = g.rider;
  g.tap(); step(g, 0.12); g.release(); // a held jump: no trick from the launch press
  assert.equal(R.tk, null, 'the press that jumped does no trick');
  step(g, 0.05);
  const pts = g.points.kid;
  g.tap(); step(g, 0.05); g.release();
  assert.ok(R.tk && R.tk.spinTo === 1 && R.tk.flip < 0.1, 'a spin');
  untilLanded(g);
  assert.equal(g.tricks, 1);
  assert.ok(R.boostT > 0, 'a boost');
  assert.ok(g.points.kid >= pts + 10, 'trick points');
  assert.ok(R.tumble <= 0);
});

test('sled: held in the air is a backflip; let go past half and it finishes itself and lands', () => {
  const g = sledding(); const R = g.rider;
  // a big hop so a flip fits (a fully held jump is about 0.9 s)
  g.tap(); step(g, 0.3); g.release();
  g.tap(); step(g, 0.45); g.release(); // 0.56 of a turn
  assert.ok(R.tk.flipTo === 1, 'finishes itself');
  untilLanded(g);
  assert.ok(R.tumble <= 0, 'landed');
  assert.equal(g.tricks, 1);
});

test('sled: let go before half, the flip eases back level: no crash, no boost', () => {
  const g = sledding(); const R = g.rider;
  g.tap(); step(g, 0.3); g.release();
  g.tap(); step(g, 0.3); g.release(); // 0.375 of a turn
  assert.equal(R.tk.flipTo, 0);
  untilLanded(g);
  assert.ok(R.tumble <= 0);
  assert.ok(!g.tricks);
});

test('sled: a flip held into the ground is a tumble', () => {
  const g = sledding(); const R = g.rider;
  g.tap(); step(g, 0.05); g.release();
  while (R.vy < 0) g.step(1 / 60);
  g.tap(); // on the way down: not time for a whole flip
  for (let i = 0; i < 600 && !R.on; i += 1) g.step(1 / 60);
  assert.ok(R.tumble > 0, 'wiped out');
  assert.ok(!g.tricks);
});

test('sled: a spin caught by the ground just snaps round: never a crash', () => {
  const g = sledding(); const R = g.rider;
  g.tap(); step(g, 0.05); g.release();
  while (R.vy < 0) g.step(1 / 60);
  step(g, 0.2);
  g.tap(); step(g, 0.03); g.release();
  untilLanded(g);
  assert.ok(R.tumble <= 0);
  assert.ok(SPIN_TIME > 0.3);
});

test('sled: a super sled still double-jumps on an air tap, and spins with it', () => {
  const g = sledding(3); const R = g.rider;
  g.tap(); step(g, 0.05); g.release();
  step(g, 0.05);
  g.tap(); step(g, 0.03); g.release();
  assert.equal(R.jumps, 2);
  assert.ok(R.tk.spinTo === 1);
});

