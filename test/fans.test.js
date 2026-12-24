import test from 'node:test';
import assert from 'node:assert/strict';
import { FanWatch, FAN_PITY, fanById } from '../js/fans.js';
import { rng } from '../js/treasure.js';

/** Plays n games of `secs` seconds one after the other on the same screen: the fans that came in each. */
function games(n, secs, dry = 0) {
  const came = []; let now = null;
  const w = new FanWatch({ map: 'bg-meadow', r: rng(7), dry, onSeen: (f) => now.push(f.id) });
  for (let g = 0; g < n; g += 1) {
    now = []; came.push(now);
    w.newGame();
    for (let t = 0; t < secs; t += 1 / 30) w.step(1 / 30, true);
  }
  return came;
}

test('fans: one or two come in every game, also when playing again on the same screen', () => {
  for (const secs of [60, 90]) for (const [i, g] of games(6, secs).entries()) assert.ok(g.length >= 1 && g.length <= 3, `game ${i + 1} of ${secs} s: ${g.length}`);
  // keepy-uppy's rounds can be a few seconds: they come after the same time of play
  const short = games(30, 6).flat().length;
  assert.ok(short >= 4 && short <= 9, `${short} fans in 180 s of short rounds`);
});

test('fans: after enough games without the rare one it comes, playing again too', () => {
  let dry = 0;
  const w = new FanWatch({ map: 'bg-meadow', r: () => 0, dry: () => dry }); // the roll always says the common one
  for (let g = 0; g <= FAN_PITY; g += 1) {
    w.newGame(); dry += 1; // play-ui.js counts a game as it starts
    for (let t = 0; t < 30; t += 1 / 30) w.step(1 / 30, true);
    assert.equal(w.seen.some((id) => fanById(id).rarity === 'rare'), g === FAN_PITY, `game ${g + 1}`);
  }
});
