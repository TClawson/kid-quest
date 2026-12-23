// Craft swim: how a scanned ocean animal (a page with moves: 'swim') lives in the water. The puppet
// and its frames are craftlive.js's; this is the swimmer's mind in place of LiveBrain, with the same
// update(): twelve times a second it works its fins the way its kind does (STROKES, the page's
// `swim`), steers slowly from place to place both along and up and down, noses down or up as it goes,
// turns round by swinging past you, and in between hangs in the water, noses at things, rolls, darts
// off, blows bubbles or does its own kind's trick (SWIMS). It breathes and blinks, sleeps hanging
// still at night and answers a poke. Pure functions, no DOM; the same seed gives the same life.
import { RATE, LiveBrain, ACTS, actPose, rand, blank, sm, env, wave, eachLeg, leg } from './craftlive.js';

const TAU = 2 * Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const CLAW = /^leg-f/;   // a crab's claws are its front legs
const eachClaw = (b, p, fn) => eachLeg(b, p, (l, role) => { if (CLAW.test(role)) fn(l, role.endsWith('f') ? -1 : 1); });

/**
 * How each kind of swimmer moves its body, by the page's `swim`. beat: ticks a round of the stroke
 * takes when it swims along; speed: how far it then goes in a tick (pixels of a 128 puppet); climb: how
 * steeply it may go up or down; nose: how much of that its nose follows; round: it has no front, so it never turns; floor:
 * it walks on the sand, with no bobbing or tilting (its depth is then how far up or down the sand); run(p, a, e, b): the pose at a
 * (0 to 1) through the stroke, done with force e (0 hanging still, 1 swimming along).
 */
export const STROKES = {
  // a sea turtle rows with its front flippers: a slow reach forward, a quick pull back that lifts it
  flippers: {
    beat: 20, speed: 2.6, climb: 0.7, nose: 0.8, push: (a) => (a > 0.55 ? 1.5 : 0.7),
    run(p, a, e, b) {
      const s = a < 0.55 ? sm(a / 0.55) : 1 - sm((a - 0.55) / 0.45);   // 0 pulled back to 1 reached forward
      const lift = Math.sin(Math.PI * clamp((a - 0.55) / 0.45, 0, 1));
      eachLeg(b, p, (l, role) => {
        const far = role.endsWith('f') ? -1 : 1;
        if (/^leg-f/.test(role)) { l.rot += far * (22 - 58 * s) * e; l.sy = 1 - 0.2 * Math.sin(Math.PI * clamp(a / 0.55, 0, 1)) * e; } else l.rot += (7 * Math.sin(TAU * a + 1) + 5) * e * far;
      });
      p.body.dy -= 3 * lift * e; p.body.rot += (2 - 4 * s) * e; p.head.rot -= (2 - 4 * s) * e; p.head.dx += 2 * lift * e; p.tail += 5 * Math.sin(TAU * a) * e;
    },
  },
  // a fish: its tail swings from side to side, which from the side looks like it getting shorter and longer; side fins fan
  tail: {
    beat: 9, speed: 2.8, climb: 0.55, nose: 0.9, push: () => 1,
    run(p, a, e, b) {
      const s = Math.sin(TAU * a); p.tails = [1 - (0.12 + 0.3 * e) * (0.5 + 0.5 * s), 1 + 0.05 * e * s]; p.root.sx = 1 - 0.03 * e * (0.5 - 0.5 * s);
      const f = Math.sin(TAU * (b.n / 11)); p.wing.rot += (10 + 6 * (1 - e)) * f; p.wing.sx = 1 - 0.12 * (0.5 + 0.5 * f);
    },
  },
  // a whale: tail up and down, the flukes a beat behind, the body rolling along with it
  fluke: {
    beat: 30, speed: 2.8, climb: 0.45, nose: 1, push: (a) => 1 + 0.35 * Math.sin(TAU * a),
    run(p, a, e, b) {
      const s = Math.sin(TAU * a); p.tail += 13 * s * (0.3 + 0.7 * e); p.tip += 17 * Math.sin(TAU * a - 1) * (0.3 + 0.7 * e); p.body.rot -= 3 * s * e; p.body.dy += 2 * s * e; p.head.rot += 2 * s * e;
      eachLeg(b, p, (l, role) => { l.rot += 9 * Math.sin(TAU * a / 2 + (role.endsWith('f') ? 1 : 0)); });
    },
  },
  // a ray: its wings beat, the near one down while the far one goes up, the tail trailing
  wings: {
    beat: 26, speed: 2.7, climb: 0.6, nose: 0.9, push: (a) => 1 + 0.4 * Math.sin(TAU * a),
    run(p, a, e) {
      const c = Math.cos(TAU * a); const k = 0.35 + 0.65 * e; p.wing.sy = 1 - 0.34 * k * (1 - c); p.wing.fsy = 1 - 0.34 * k * (1 + c); p.wing.rot += 3 * Math.sin(TAU * a) * k;
      p.body.dy -= 3 * Math.sin(TAU * a) * k; p.body.rot += 2 * c * k; p.tail += 7 * Math.sin(TAU * a - 1.4) * k; p.tip += 8 * Math.sin(TAU * a - 2.2) * k;
    },
  },
  // an octopus: it squeezes water out and shoots along, arms closing behind it, then spreads them again
  arms: {
    beat: 22, speed: 2.4, climb: 0.7, nose: 0.5, push: (a) => (a < 0.3 ? 2.6 : 0.45),
    run(p, a, e, b) {
      const shut = a < 0.25 ? sm(a / 0.25) : 1 - sm((a - 0.25) / 0.75); const roles = Object.keys(b.g.leg); const mid = (roles.length - 1) / 2;
      roles.forEach((role, i) => { const l = leg(p, role); l.rot += (i - mid) * 7 * shut * e + 7 * Math.sin(b.n / 7 - i * 0.9) * (1 - 0.5 * e * shut); l.sy = 1 + 0.16 * shut * e - 0.05 * (1 - shut); });
      p.body.sx = 1 - 0.08 * shut * e; p.body.sy = 1 + 0.08 * shut * e; p.head.dy -= 1 * shut * e;
    },
  },
  // a jellyfish: the bell squeezes and lifts it, then it sinks a little while everything under it trails
  pulse: {
    beat: 22, speed: 0.7, climb: 3, nose: 0.12, push: () => 1, bob: 5, round: true,
    run(p, a, e, b) {
      const shut = a < 0.3 ? sm(a / 0.3) : 1 - sm((a - 0.3) / 0.7); const k = 0.55 + 0.45 * e; p.body.sx = 1 - 0.18 * shut * k; p.body.sy = 1 + 0.12 * shut * k; p.root.dy -= 9 * shut * k;
      Object.keys(b.g.leg).forEach((role, i) => { const l = leg(p, role); l.rot += 6 * Math.sin(b.n / 9 - i * 0.8); l.sy = 1 + 0.16 * (a < 0.3 ? -shut : shut) * k; });
    },
  },
  // a mandarinfish: it hovers, its side fin a blur, paddling with the two wide fins under it by turns, the tail only following
  hover: {
    beat: 15, speed: 1.7, climb: 0.9, nose: 0.45, push: (a) => 1 + 0.5 * Math.sin(2 * TAU * a),
    run(p, a, e, b) {
      const f = b.n % 2 ? 1 : -1; p.wing.sx = 0.86 + 0.14 * f; p.wing.rot += 9 * f; const s = Math.sin(TAU * a);
      eachLeg(b, p, (l, role) => { const far = role.endsWith('f') ? -1 : 1; l.rot += 15 * s * far * (0.45 + 0.55 * e); l.sx = 1 - 0.12 * Math.max(0, s * far); });
      p.tails = [1 - 0.14 * (0.5 + 0.5 * Math.sin(b.n / 5)), 1]; p.root.dy -= 2 * Math.sin(b.n / 6); p.head.rot += 2 * Math.sin(b.n / 9);
    },
  },
  // a hermit crab: it walks along the sand, its legs stepping by turns, the shell rocking, claws and feelers testing the way
  crawl: {
    beat: 9, speed: 1.7, climb: 0.35, nose: 0, floor: true, push: () => 1,
    run(p, a, e, b) {
      Object.keys(b.g.leg).filter((role) => !CLAW.test(role)).forEach((role, i) => { const u = TAU * (a + (i % 2) * 0.5 + (role.endsWith('f') ? 0.25 : 0)); const l = leg(p, role); l.rot += 13 * Math.sin(u) * e; l.lift = 5 * Math.max(0, Math.cos(u)) * e; });
      eachClaw(b, p, (l, far) => { l.rot += far * (3 * Math.sin(b.n / 7) + 3 * Math.sin(TAU * a) * e); });
      p.body.rot += 2 * Math.sin(TAU * a) * e; p.body.dy -= 1.5 * Math.abs(Math.sin(TAU * a)) * e; p.ears = [6 * Math.sin(b.n / 6), 7 * Math.sin(b.n / 8 + 1)];
    },
  },
  // a seahorse: upright, hardly moving, the little fin on its back a blur, the tail curling and uncurling
  drift: {
    beat: 24, speed: 0.9, climb: 1.4, nose: 0.15, push: () => 1, bob: 4,
    run(p, a, e, b) { p.wing.sx = b.n % 2 ? 0.7 : 1; p.wing.rot += b.n % 4 < 2 ? 5 : -5; p.root.dy -= 3 * Math.sin(TAU * a); p.root.rot += 3 * Math.sin(TAU * a / 1 + 1); p.tail += 7 * Math.sin(b.n / 13); p.tip += 14 * Math.sin(b.n / 13 - 1); p.head.rot += 3 * Math.sin(b.n / 17); },
  },
};
const upright = (g) => g.swim === 'pulse' || g.swim === 'drift';
/** Does this puppet (its geom) walk on the sand, not swim? */
export const walks = (g) => Boolean(STROKES[g.swim]?.floor);
const afloat = (g) => !walks(g);
const lying = (g) => !upright(g) && afloat(g);
const is = (...kinds) => (g) => kinds.includes(g.swim);

/** Bubbles going up from the mouth: how many, over the act's ticks. */
function bubbles(b, p, n, many = 3, from = 0) {
  const [x, y] = b.g.mouth; for (let i = 0; i < many; i += 1) { const u = (n - from - 3 * i) / 16; if (u >= 0 && u < 1) p.fx.push({ kind: i % 2 ? 'bub' : 'bubble', x: x + 8 + 5 * Math.sin(u * 9 + i * 2), y: y - 34 * u }); }
}

/** A hermit crab drawn back into its shell: e 0 out, 1 all the way in. The shell sinks onto the sand as the legs go. */
function tuck(b, p, e) {
  p.tucked = e > 0.9; p.head.dx -= 42 * e; p.head.dy += 14 * e; p.ears = [-38 * e, -62 * e]; p.root.dy += 13 * e;
  eachLeg(b, p, (l, role) => { const claw = CLAW.test(role); l.rot *= 1 - e; l.lift = 0; l.dx -= (claw ? 30 : 8) * e; l.dy -= (claw ? 8 : 16) * e; l.sx = 1 - (claw ? 0.55 : 0.65) * e; l.sy = 1 - (claw ? 0.5 : 0.65) * e; });
}

/**
 * What a swimmer can do. As craftlive.js ACTS: w how often it is picked, N ticks, cool, key (the tick that
 * shows it best), needs (a test of the puppet's geom); go: how hard it swims along while it does it (0 to 1.6 of its
 * speed; toward the place it is steering for), stays (a test of its geom: whoever fits it does this on the spot), run(b, p, n, N).
 */
export const SWIMS = {
  cruise: { w: 6, N: (r) => 40 + Math.floor(r() * 50), cool: 0, key: 6, go: 1, run() {} },
  glide: { w: 3, N: [24, 44], cool: 0, key: 8, go: 0.35, run() {} },
  hang: { w: 2.5, N: [20, 40], cool: 40, key: 8, go: 0, run() {} },
  nibble: {
    w: 2.5, N: 34, cool: 90, key: 13, go: 0, needs: lying,
    run(b, p, n, N) { const e = env(n, N, 6, 6); p.root.mid = true; p.root.rot += 26 * e; const peck = e > 0.95 && n % 6 < 2 ? 1 : 0; p.root.dx += 3 * peck; p.root.dy += 3 * peck; p.head.rot += 6 * peck; },
  },
  dart: {
    w: 1.5, N: 16, cool: 130, key: 4, go: 2.4, needs: lying,
    run(b, p, n, N) { const e = env(n, N, 2, 6); p.root.sx *= 1 + 0.06 * e; p.root.sy *= 1 - 0.05 * e; for (let i = 0; i < 3; i += 1) { const u = (n - 2 * i) / 12; if (u > 0 && u < 1) p.fx.push({ kind: 'bub', x: -b.g.w / 2 - 6 - 14 * u, y: -b.g.h * (0.4 + 0.12 * i) - 8 * u }); } },
  },
  roll: {
    w: 1.2, N: 26, cool: 200, key: 9, go: 0.5, needs: is('flippers', 'wings', 'fluke', 'tail'),
    run(b, p, n, N) { p.root.mid = true; p.root.rot -= 360 * sm(n / (N - 1)); },
  },
  waggle: {
    w: 1.5, N: 20, cool: 120, key: 5, go: 0, needs: afloat,
    run(b, p, n, N) { const e = env(n, N, 2, 4); const s = n % 4 < 2 ? 1 : -1; p.root.mid = true; p.root.rot += 9 * s * e; p.tail -= 10 * s * e; p.head.rot -= 5 * s * e; },
  },
  bubbles: { w: 1.6, N: 34, cool: 120, key: 12, go: 0, run(b, p, n) { p.head.rot -= 6 * sm(n / 5); bubbles(b, p, n, 5, 3); } },
  twirl: {
    w: 1, N: 20, cool: 200, key: 6, go: 0, needs: afloat,
    run(b, p, n, N) { const t = n / (N - 1); const c = Math.cos(TAU * 2 * sm(t)); p.root.mid = true; p.root.sx *= Math.max(0.25, Math.abs(c)); p.turn = c < 0; },
  },
  // its own kind's
  fan: {
    w: 2, N: 34, cool: 130, key: 14, go: 0, needs: is('tail', 'hover'),
    run(b, p, n, N) { const e = env(n, N, 6, 8); eachLeg(b, p, (l, role) => { l.rot += (role.endsWith('f') ? -1 : 1) * 16 * e; l.sx = 1 + 0.2 * e; l.sy = 1 + 0.15 * e; }); p.wing.sx = 1 + 0.3 * e; p.wing.sy = 1 + 0.3 * e; p.wing.rot += (n % 4 < 2 ? 5 : -5) * e; p.tails = [1 + 0.12 * e, 1 + 0.18 * e]; p.root.sy *= 1 + 0.05 * e; },
  },
  stretch: {
    w: 1.6, N: 34, cool: 130, key: 14, go: 0.15, needs: is('flippers', 'fluke'),
    run(b, p, n, N) { const e = env(n, N, 7, 8); eachLeg(b, p, (l, role) => { const far = role.endsWith('f') ? -1 : 1; l.rot = (/^leg-f/.test(role) ? -44 : 16) * far * e; }); p.head.rot -= 12 * e; p.head.dx += 3 * e; p.tail -= 14 * e; if (n > 10 && n < 24) p.eyes = 'shut'; },
  },
  squeeze: {
    w: 1.8, N: 24, cool: 150, key: 7, go: 0, needs: is('arms', 'pulse'),
    run(b, p, n, N) { const e = env(n, N, 5, 5); const s = Math.sin(n / 1.6); p.body.sx = 1 + 0.16 * e; p.body.sy = 1 - 0.14 * e; Object.keys(b.g.leg).forEach((role, i, all) => { leg(p, role).rot += (i - (all.length - 1) / 2) * -13 * e + 4 * s * e; }); },
  },
  curl: {
    w: 2, N: 40, cool: 110, key: 16, go: 0, needs: is('drift'),
    run(b, p, n, N) { const e = env(n, N, 7, 8); p.tail += 22 * e; p.tip += 34 * e; p.head.rot += 12 * e; p.root.rot = 6 * Math.sin(n / 5) * e; },
  },
  net: {   // a humpback's ring of bubbles, blown round it from below: what it fishes with
    w: 1.8, N: 54, cool: 170, key: 26, go: 0.2, needs: is('fluke'),
    run(b, p, n, N) {
      const e = env(n, N, 8, 8); p.root.rot -= 12 * e; p.head.rot -= 5 * e; const far = b.g.w * 0.62;
      for (let i = 0; i < 16; i += 1) { const u = (n - 2 * i) / 26; if (u <= 0 || u >= 1) continue; const a = (TAU * i) / 16; p.fx.push({ kind: i % 3 ? 'bubble' : 'bub', x: far * Math.cos(a) * (1 - 0.35 * u) + 3 * Math.sin(u * 9 + i), y: 10 + 12 * Math.sin(a) - b.g.h * 1.25 * u }); }
    },
  },
  hide: {   // a hermit crab pulls itself into its shell, waits, looks out with its eyes first and comes out
    w: 2.2, N: 52, cool: 150, key: 18, go: 0, needs: walks,
    run(b, p, n, N) { const e = n < 24 ? sm(n / 5) : n < 36 ? 1 - 0.32 * sm((n - 24) / 5) : 0.68 * (1 - sm((n - 38) / 10)); tuck(b, p, e); if (n > 8 && n < 24 && n % 7 < 2) p.body.rot += n % 14 < 7 ? 2 : -2; },
  },
  snap: {   // both claws up, open and shut
    w: 2.2, N: 32, cool: 110, key: 9, go: 0, needs: walks,
    run(b, p, n, N) { const e = env(n, N, 5, 6); const s = n % 6 < 3 ? 1 : 0; eachClaw(b, p, (l) => { l.rot -= (30 + 9 * s) * e; l.dy -= 3 * e; l.sy = 1 - 0.1 * s * e; }); p.body.rot -= 5 * e; p.head.dy -= 2 * e; },
  },
  scuttle: { w: 1.6, N: 26, cool: 100, key: 6, go: 2.2, needs: walks, run(b, p) { p.ears = [-14, -10]; } },
  // asked for by the screen
  turn: { w: 0, N: 7, go: 0.3, quiet: true, key: 3, run(b, p, n) { p.root.sx *= [0.82, 0.55, 0.28, 0.28, 0.55, 0.82, 0.95][n]; if (n === 3) b.facing = -b.facing; } },
  sleep: {
    w: 0, N: Infinity, go: 0, key: 30, still: true,
    run(b, p, n) {
      const e = sm((n + 1) / 12); p.eyes = n < 5 ? 'half' : 'shut'; if (walks(b.g)) { tuck(b, p, 0.62 * e); p.ears = [-90 * e, -110 * e]; p.body.dy -= 0.6 + 0.6 * wave(n, 50); } else { p.root.mid = true; p.root.rot += (upright(b.g) ? 4 : 7) * e; p.root.dy += 2 * wave(n, 60); p.head.rot += 6 * e; p.tail += 6 * e; }
      if (n > 14) { const t = b.g.top; for (const [kind, o] of [['z', 0], ['Z', 0.5]]) { const u = (n / 34 + o) % 1; p.fx.push({ kind, x: t[0] + 8 + 10 * u + 2 * Math.sin(u * 9), y: t[1] + 4 - 22 * u }); } }
    },
  },
  wake: { w: 0, N: 16, go: 0, key: 5, still: true, run(b, p, n, N) { const e = env(n, N, 3, 5); p.eyes = n < 5 ? 'shut' : n < 10 ? 'half' : 'open'; p.root.sy *= 1 + 0.06 * e; p.head.rot -= 12 * e; bubbles(b, p, n, 2, 4); } },
  no: { w: 0, N: 10, go: 0, key: 3, still: true, run(b, p, n, N) { const e = env(n, N, 1, 2); const s = n % 4 < 2 ? 1 : -1; p.head.rot += (walks(b.g) ? 6 : 14) * s * e; if (walks(b.g)) eachClaw(b, p, (l) => { l.rot += 10 * s * e; }); else { p.root.mid = true; p.root.rot += 5 * s * e; } } },
  happy: {
    w: 0, N: 24, go: 0.2, key: 6, still: true,
    run(b, p, n, N) {
      if (walks(b.g)) {   // two hops with its claws up
        const u = (n % 8) / 7; if (n < 16) p.root.dy -= 34 * u * (1 - u); eachClaw(b, p, (l) => { l.rot -= (28 + (n % 4 < 2 ? 8 : 0)) * env(n, N, 3, 6); });
      } else p.root.mid = true;
      if (upright(b.g)) { const c = Math.cos(TAU * sm(n / (N - 1))); p.root.sx *= Math.max(0.25, Math.abs(c)); p.turn = c < 0; } else if (lying(b.g)) p.root.rot -= 360 * sm(n / (N - 5));
      p.eyes = n < 18 ? 'shut' : 'open'; const t = b.g.top; for (const o of [0, 0.4]) { const u = n / 24 + o; if (u < 1) p.fx.push({ kind: 'heart', x: t[0] + 4 + 16 * o + 3 * Math.sin(u * 8), y: t[1] - 2 - 20 * u }); }
    },
  },
  startle: {
    w: 0, N: 18, go: 2.2, key: 2, still: true, stays: walks,
    run(b, p, n, N) { const e = env(n, N, 1, 8); if (walks(b.g)) tuck(b, p, env(n, N, 2, 5)); else { p.root.sx *= 1 + 0.08 * e; p.root.sy *= 1 - 0.06 * e; } bubbles(b, p, n, 4); if (n < 8) p.fx.push({ kind: 'bang', x: b.g.top[0] + 12, y: b.g.top[1] - 4 }); },
  },
};

/** The names of what a swimmer can do of its own accord (geom: only what fits its body). */
export const swimsFor = (geom = null) => Object.keys(SWIMS).filter((a) => SWIMS[a].w > 0 && (!geom || !SWIMS[a].needs || SWIMS[a].needs(geom)));

/**
 * A swimmer's mind. update(dt, inputs) as LiveBrain's, with y as well: where it is up (less) or down from where it
 * began, in frame pixels. inputs also has depth: [up, down], how far from there it may go (as room is along), and
 * haste (1): how much faster than its own pace it swims.
 * steer(x, y) sends it to a place (in those pixels) at once.
 */
export class SwimBrain {
  constructor(L, seed = 1) {
    this.L = L; this.g = L.geom; this.kind = 'swim'; this.r = rand(seed * 7919 + 13); this.S = STROKES[L.geom.swim] || STROKES.tail;
    this.n = Math.floor(this.r() * 60); this.acc = 0; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.facing = 1; this.a = this.r(); this.e = 0; this.tilt = 0;
    this.act = null; this.last = null; this.cool = {}; this.out = null; this.poked = false; this.wanted = null; this.rush = false; this.to = null; this.blinkAt = 20 + Math.floor(this.r() * 40); this.blinks = [];
  }

  update(dt, inputs = {}) {
    this.acc += Math.max(0, dt || 0); let ticks = 0; const x0 = this.x;
    if (inputs.poke) this.poked = true;
    if (inputs.want) { this.wanted = inputs.want; this.rush = Boolean(inputs.now); }
    while (this.acc >= 1 / RATE - 1e-9 || !this.out) { if (this.out) this.acc -= 1 / RATE; this.tick(inputs); ticks += 1; }
    return { ...this.out, moved: this.x - x0, ticks };
  }

  steer(x, y) { this.to = [x, y]; if (this.act && !this.act.def.go) this.act = null; }

  begin(name) { const a = SWIMS[name]; const N = typeof a.N === 'function' ? a.N(this.r) : Array.isArray(a.N) ? a.N[0] + Math.floor(this.r() * (a.N[1] - a.N[0] + 1)) : a.N; this.act = { name, def: a, n: 0, N, v: {} }; if (a.cool) this.cool[name] = this.n + N + a.cool; }

  bounds(inputs) {
    const two = (v, d) => (v == null ? d : Array.isArray(v) ? v : [-v, v]); const still = inputs.travels === false;
    return still ? [[this.x, this.x], [this.y, this.y]] : [two(inputs.room, [-60, 60]), two(inputs.depth, [-20, 20])];
  }

  pick(inputs) {
    let name = null; if (this.wanted && SWIMS[this.wanted]) { name = this.wanted; this.wanted = null; } else {
      const list = swimsFor(this.g).filter((a) => !(this.cool[a] > this.n) && (a !== this.last || a === 'cruise')); let sum = 0; for (const a of list) sum += SWIMS[a].w;
      let at = this.r() * sum; name = 'glide'; for (const a of list) { at -= SWIMS[a].w; if (at <= 0) { name = a; break; } }
    }
    this.last = name; this.begin(name);
  }

  tick(inputs) {
    const p = blank(); p.air = !this.S.floor; this.n += 1; const n = this.n; const now = this.act?.name; const { r, S } = this; const k = this.L.k;
    if (this.poked && now !== 'happy' && now !== 'startle') { this.poked = false; this.begin(now === 'sleep' || r() < 0.4 ? 'startle' : 'happy'); }
    else if (inputs.asleep && now !== 'sleep' && now !== 'startle' && now !== 'happy') this.begin('sleep');
    else if (!inputs.asleep && now === 'sleep') this.begin('wake');
    else if (this.rush && this.wanted && now !== 'sleep' && now !== 'wake') { this.rush = false; this.pick(inputs); }
    if (!this.act || this.act.n >= this.act.N) { if (inputs.asleep) this.begin('sleep'); else this.pick(inputs); }

    // where it is going: a new place when it has got there, more often far along than far up or down
    const [[x0, x1], [y0, y1]] = this.bounds(inputs);
    if (!this.to || Math.hypot(this.to[0] - this.x, this.to[1] - this.y) < 6 || this.to[0] < x0 - 1 || this.to[0] > x1 + 1) this.to = [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0)];
    let { act } = this; const dx = this.to[0] - this.x; const dy = this.to[1] - this.y; const room = x1 > x0 || y1 > y0;
    if (act.def.go && room && !S.round && Math.abs(dx) > 10 * k && Math.sign(dx) !== this.facing && act.name !== 'turn' && act.name !== 'roll' && act.name !== 'happy') { const keep = act; this.begin('turn'); this.next = keep; act = this.act; }

    // how hard it swims, and the stroke
    const go = act.def.stays?.(this.g) ? 0 : act.def.go; const want = room ? go : Math.min(go, 0.6); this.e += (Math.min(1, want) - this.e) * 0.18; const e = this.e;
    this.a = (this.a + (0.45 + 0.55 * e + (want > 1 ? 0.8 : 0)) / S.beat) % 1; S.run(p, this.a, e, this);
    p.root.mid = !S.floor;
    const pace = S.speed * k * want * S.push(this.a) * (inputs.haste || 1); const far = Math.hypot(dx, dy) || 1; const slow = clamp(far / (20 * k), 0.25, 1);
    const tx = room && want ? Math.sign(dx) * Math.min(Math.abs(dx), pace * slow) * (S.round || Math.sign(dx) === this.facing || Math.abs(dx) < 10 * k ? 1 : 0.1) : 0;
    const ty = room && want ? clamp(dy * 0.08, -pace * S.climb * slow, pace * S.climb * slow) : 0;
    this.vx += (tx - this.vx) * 0.22; this.vy += (ty - this.vy) * 0.16; this.x = clamp(this.x + this.vx, Math.min(x0, this.x), Math.max(x1, this.x)); this.y = clamp(this.y + this.vy, Math.min(y0, this.y), Math.max(y1, this.y));
    const nose = Math.abs(this.vx) + Math.abs(this.vy) > 0.05 ? (Math.atan2(this.vy, Math.max(0.6 * k, Math.abs(this.vx))) * 180) / Math.PI : 0;
    this.tilt += (clamp(nose * S.nose, -26, 26) - this.tilt) * 0.2; p.root.rot += act.name === 'turn' ? this.tilt * [0.7, 0.35, 0, 0, 0.35, 0.7, 1][act.n] : this.tilt;   // it levels out as it swings past you
    p.root.dy += (S.bob || S.floor ? 0 : 2) * Math.sin((TAU * n) / 46);   // it hangs in the water, never quite still

    if (!act.def.still) this.ambient(p, n);
    act.def.run(this, p, act.n, act.N, act.v); act.n += 1;
    if (act.name === 'turn' && act.n >= act.N) { this.act = this.next || null; this.next = null; }
    p.flip = (this.facing < 0) !== Boolean(p.turn);
    this.out = { pose: p, x: Math.round(this.x), y: Math.round(this.y), lift: 0, facing: this.facing, act: act.name };
  }

  ambient(p, n) {
    if (n >= this.blinkAt) { this.blinks = [1, 1]; this.blinkAt = n + 40 + Math.floor(this.r() * 60); }
    if (this.blinks.length && this.blinks.shift()) p.eyes = 'shut';
    if (lying(this.g)) p.head.rot += 3 * Math.sin(n / 31);
  }
}

/** The mind for a live puppet: a swimmer's for one that swims. */
export const brainOf = (L, seed = 1) => (L.moves === 'swim' ? new SwimBrain(L, seed) : new LiveBrain(L, seed));

/** The pose that shows an act best (craftlive.js actPose), a swimmer's too. */
export function poseOf(L, act, seed = 7) {
  if (L.moves !== 'swim') return actPose(L, act, seed);
  const b = new SwimBrain(L, seed); const key = SWIMS[act]?.key ?? 4; let out = b.update(0, { travels: false, want: act, now: true });
  for (let i = 0; i < 80 && !(out.act === act && b.act.n > key); i += 1) out = b.update(1 / RATE, { travels: false });
  return out.pose;
}

/** Is this the name of something an animal does, on land or in the water? */
export const isAct = (name) => name in ACTS || name in SWIMS;
