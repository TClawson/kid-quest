// Buccaneer Bay's visitor games: the ball games on the rolling deck (js/deckroll.js), the
// cannonball of keepy-uppy, and the photo train's Smugglers' Path with its fans and animals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLL, rollAt, slopeSpeed } from '../js/deckroll.js';
import { SOCCER_TWISTS, HOCKEY_TWISTS, FOOTBALL_TWISTS } from '../js/mapplay.js';
import { DECK } from '../js/tagfun.js';
import { mapCritters } from '../js/critters.js';
import { PhotoTrain, ROUTES } from '../js/phototrain.js';
import { CRITTERS } from '../js/bloomart.js';

// the games draw their buddies on canvases: a do-nothing one is enough here
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'canvas' ? { width: 1, height: 1 } : () => {}) });
globalThis.document ??= { createElement: () => ({ getContext: () => ctx2d }) };
const kid = { buddy: { species: 'fox', outfit: {} }, name: 'Sam', gear: { soccer: 1, hockey: 1, football: 1 } };
const visitor = { buddy: { species: 'bear', outfit: {} }, name: 'Max', gear: { soccer: 1, hockey: 1, football: 1 } };
const dt = 1 / 60;

test('the deck rolls slowly to both sides, as much to one as to the other', () => {
  let sum = 0; let max = -9; let min = 9; let step = 0;
  for (let i = 0; i < 1200; i += 1) { const r = rollAt((i / 1200) * ROLL.period); sum += r; max = Math.max(max, r); min = Math.min(min, r); step = Math.max(step, Math.abs(rollAt(((i + 1) / 1200) * ROLL.period) - r)); }
  assert.equal(max, 1); assert.equal(min, -1);
  assert.ok(Math.abs(sum) < 1e-6, 'nobody has the low side longer');
  assert.ok(step < 0.02, 'it never jerks');
});

test('downhill is fast, uphill is slow, across the slope and on a level deck nothing changes', () => {
  for (const k of [DECK, FOOTBALL_TWISTS['bg-pirate'].roll]) {
    assert.ok(Math.abs(slopeSpeed(1, 10, 0, k) - k.down) < 1e-9);
    assert.ok(Math.abs(slopeSpeed(1, -10, 0, k) - k.up) < 1e-9);
    assert.ok(Math.abs(slopeSpeed(-1, -10, 0, k) - k.down) < 1e-9);
    assert.equal(slopeSpeed(1, 0, 10, k), 1);
    assert.equal(slopeSpeed(0, 10, 0, k), 1);
    assert.equal(slopeSpeed(1, 0, 0, k), 1);
  }
  assert.ok(HOCKEY_TWISTS['bg-pirate'].roll.push > 0);
});

test('keepy-uppy: every sixth ball is a cannonball, it drops faster, and a perfect kick on it is +2 more', async () => {
  const { Play } = await import('../js/play.js');
  const tw = SOCCER_TWISTS['bg-pirate'].cannon;
  const g = new Play({ W: 213, H: 120, kind: 'soccer', map: 'bg-pirate', seed: 3, kid, visitor });
  g.tap(g.W / 2, g.H / 2);
  let was = false; let balls = 0; let bonus = 0; const at = [];
  for (let i = 0; i < 60 * 90 && g.phase === 'play' && g.count < 40; i += 1) {
    const b = g.ball;
    if (b.cannon && !was) { balls += 1; at.push(g.count); }
    was = Boolean(b.cannon);
    if (b.state === 'air' && g.t >= b.contact - dt / 2) {
      const k = b.to; k.x = k.tx; k.y = k.ty; const before = g.count; const shot = b.cannon; const who = g.want || k; g.tap(who.x, who.y - 10);
      if (shot && g.count - before >= 1 + tw.plus) bonus += 1;
    }
    g.step(dt);
  }
  assert.ok(g.count >= 40, `kept it up (${g.count})`);
  assert.ok(balls >= 3, `cannonballs came (${balls})`);
  assert.ok(at.slice(1).every((n, i) => n - at[i] >= tw.every), `not too often (${at})`);
  assert.ok(bonus >= 1, 'a perfect cannon kick is worth more');
  assert.ok(tw.beat < 1);
});

test('the photo train: a full roster, the sun sets on the way, and a second track', () => {
  const list = mapCritters('bg-pirate'); const th = new PhotoTrain({ W: 213, H: 133, map: 'bg-pirate', seed: 11, day: '2026-07-15', season: 'summer', night: false, found: 9, onPhoto: () => 'new', onClue: () => {}, kid, visitor }).theme;
  assert.ok(th.dusk && th.cart, 'a mine cart that rides into the sunset');
  assert.ok(ROUTES['bg-pirate'], 'the Smugglers’ Path');
  assert.ok(list.some((c) => c.dusk) && list.some((c) => c.day), 'evening animals and day animals');
  assert.ok(list.filter((c) => !c.dusk).length >= 6, 'enough of them before the sunset');
  for (const c of list) assert.ok(!/—/.test(JSON.stringify(c)), `${c.id}: plain punctuation`);
});

test('the garden has the headlight beetle, and none of the other maps’ hummingbird or hermit crab', () => {
  const ids = CRITTERS['bg-pirate'].map((c) => c.id);
  assert.ok(ids.includes('headlightbeetle') && ids.includes('cubanparrot'));
  assert.ok(!ids.some((id) => /hummingbird|hermit/.test(id)));
});
