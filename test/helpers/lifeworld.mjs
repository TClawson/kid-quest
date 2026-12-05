// A map's moving things (maplife.js lives) run as maplife.js runs them, 12.5 steps a second, on a
// fixed run of chances in place of Math.random: for the unit tests of the creature modules.

/** Runs fn with a fixed run of chances in place of Math.random. */
export function chances(seed) {
  let s = seed;
  const random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  return (fn) => { const real = Math.random; Math.random = random; try { return fn(); } finally { Math.random = real; } };
}
/** make() builds the life; view is what the kid can see. steps(n), until(ok(about), most). */
export function world(make, view, seed = 7) {
  const run = chances(seed);
  const life = run(make);
  const w = { life, t: 0, run };
  w.steps = (n) => run(() => { for (let i = 0; i < n; i += 1) { w.t += 80; life.step(w.t, view); } });
  /** Steps until `ok(about)` holds; false if it never does in `most` steps. */
  w.until = (ok, most = 4000) => { for (let i = 0; i < most; i += 1) { if (ok(life.about())) return true; w.steps(1); } return false; };
  return w;
}
/** An open spot anywhere on a map of aw x ah (as the village's openSpot, without houses). */
export const openSpotIn = (aw, ah) => ({ top, bottom }) => ({ x: 26 + Math.random() * (aw - 70), y: Math.max(28, top) + Math.random() * Math.max(1, Math.min(ah - 40, bottom) - Math.max(28, top) - 16) });
