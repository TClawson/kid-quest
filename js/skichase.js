// The map chaser in the ski race from behind (Taylor, 2026-11-29; js/chasers.js has the chasers, the
// chase's clock and its numbers): about one race in four, a while into it, the map's chaser turns up
// behind the buddy. The buddy is scared and the race is at 2x at once. Again and again the chaser
// marks a lane on the snow from behind (the tell, 1.0 s: for its first 0.3 s it follows where the
// buddy is heading, then it stays) and shoots up it past the buddy (the lunge); steer out of the
// lane. While it chases, the kid's clock runs slow (the rule's clock: half speed). A hit is a bonk: the
// time goes up by the rule's hit, the speed is the clean-skiing rule's again, the chaser laughs beside
// the tumbling buddy and runs off into the trees. Last until it tires and it gives up: the rule's
// escape off. In the air and in a shortcut's chute a lunge passes harmlessly; it counts as a dodge.
// The rule (r.rule): SKI_CHASE_CLOCK, SKI_HIT_SECS, SKI_ESCAPE_SECS (chasers.js).
//
// Everything on the hill moves downhill, so the chaser never turns round: it comes from behind the
// camera, passes the buddy and then is simply slower than it for a moment and drops back. Where it
// is: z (down the hill) and x (across), as for the riders. Behind the buddy it stands at HOME world px
// back; the view draws that place at the screen's bottom edge, whatever the screen (skiview.js).
//
// Fair on every hill, and no longer a wait than that needs: a tell begins whenever a buddy who holds
// still while the lane is marked, leans out of it a moment after it stays, and then steers for what the
// hill asks next gets through without a hit (chaseRoom): not in a chute or its way in, not in the air
// but for a flight's last moment, never with its lane over a kicker's or a vent's landing or a boost
// pad ahead; with a side to lean out to that has nothing to crash into (a tree, a rock, the lava, an
// alley's wall) until the lunge has gone by; a crevasse row crossed on its bridge, or far enough on to
// steer back to the bridge after the lunge; a gravity well's pull and the wind's turn played as the
// buddy drifts with them. It waits until there is room, and the chaser turns up where its chase has the
// most (chaseZ). On the mud the lane is marked where the buddy heads and stays (followFor). The chase
// ends (a bonk, or tired) before the finish on every hill.
//
// Pure: no DOM. skirules.js calls chaseStep each step; the view and the HUD read race.ch.
import { chaserFor, rollChase, Chase, APPEAR_T, DASH, MAP_CHASERS, FIRST_ATTACK, MAX_T, gapAt, SPEED_UP } from './chasers.js';
import { ALLEY, MUD } from './skislope.js';

export const CHASE = {
  from: 0.1, to: 0.2, // where on the hill it turns up (a share of the hill's length): its whole chase fits before the finish
  tell: 1.0, // the skis' wind-up: steering takes longer than the sled's tap
  follow: 0.3, // the lane follows where the buddy is heading this long into the tell, then stays
  lead: 0.35, // where the buddy is heading: its sideways speed over this many seconds
  hw: 9, // the lane's half width across the hill (world px)
  hit: 12, // a lunge (or a touch as it falls back) gets the buddy this close across: the lane and a ski
  home: 40, // behind the buddy, between lunges (world px; drawn at the screen's bottom edge)
  past: 16, // the lunge runs on this far past the buddy's row
  reach: 0.62, // (the lunge passes the buddy's row this far into it: most of it is the run up from behind)
  back: 0.6, // falling back
  swing: 22, // how far to one side it swings as it drops back (world px)
  end: 3.2, // it gives up if the finish is nearer than this many seconds of the buddy's speed
};
/** When it laughs beside the tumbled buddy (s into its cheer): the second once the first word has gone. */
export const LAUGH_AT = [0.3, 1.5];
/**
 * How long the lane follows where the buddy is heading (s into the tell): on Mudslide Gully's mud not at
 * all. There the buddy's line follows a moved finger late (MUD), so the lane stays where it is marked
 * from the start: the whole tell to steer out of it, as long as anywhere else to get clear.
 */
export const followFor = (S) => (S.slip ? 0 : CHASE.follow);
/** The hills whose chaser comes in the race from behind: every hill (each has its own, js/chasers.js MAP_CHASERS). */
export const CHASE_HILLS = new Set(Object.keys(MAP_CHASERS));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
/** The first of a list sorted by z at or past z. */
const fromZ = (list, z) => { let lo = 0; let hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].z < z) lo = m + 1; else hi = m; } return lo; };

/**
 * Where in a race the chaser turns up (a z), or null: rolled as before (rollChase, CHANCE), on the hill's
 * own length. Given the slope S, it picks its moment in the same window: where its chase lies over the
 * stretch with the most room for lunges (roomFor), the rolled place among those as good.
 */
export function chaseZ(seed, len, force, S = null) {
  const z0 = Math.round(len * CHASE.from); const z1 = Math.round(len * CHASE.to);
  const at = rollChase(seed, z0, z1, force);
  if (at == null || !S) return at;
  const tries = []; for (let z = z0; z <= z1; z += 10 * S.F) tries.push({ z: Math.round(z), n: roomFor(S, z) });
  const best = Math.max(...tries.map((t) => t.n));
  return tries.filter((t) => t.n >= best - 0.5).reduce((p, q) => (Math.abs(q.z - at) < Math.abs(p.z - at) ? q : p)).z;
}

/**
 * How many lunges a chase that turns up at z has room for, from the course alone: its clock walked down
 * the hill at the chase's speed, a tell waiting while a crevasse row is too near to steer back to its
 * bridge, a kicker's flight or landing lies ahead under the lane, or a chute's way in is near.
 */
function roomFor(S, z) {
  const v = S.pace * SPEED_UP; const run = v * (CHASE.tell + DASH) + CHASE.past;
  const held = (zz) => S.cracks.some((q) => q.z - zz > 0.3 * v && q.z - zz < (CLEAR_T + 0.6) * v)
    || S.kickers.some((kk) => kk.z + kk.air * v + 12 > zz && kk.z < zz + run)
    || S.sections.some((s) => s.gate > zz - 10 && s.z0 - 60 * S.F < zz + run);
  const dt = 0.05; let t = 0; let next = FIRST_ATTACK; let n = 0;
  for (let zz = z + v * APPEAR_T; t < MAX_T; t += dt, zz += v * dt) {
    if (t >= next && !held(zz)) { n += 1; next = t + gapAt(t); t += CHASE.tell + DASH + CHASE.back - dt; zz += v * (CHASE.tell + DASH + CHASE.back - dt); }
  }
  return n;
}

/** The lane's x at depth z (a place across the hill, so that it follows the piste's bends as the buddy's own line does). */
export function laneX(r, z) { return r.S.xAt(r.ch.lane, z); }

/** Where the buddy is heading: its x a moment ahead, as a place on the piste. */
function heading(r) {
  const K = r.kid; const S = r.S; const ahead = K.z + K.v * CHASE.lead;
  return clamp(S.aAt(K.x + Math.sin(K.head) * K.v * CHASE.lead, ahead), -1, 1);
}

/**
 * The moments of a lunge from its tell's start (s), as the fairness check plays them: the buddy holds
 * still while the lane is marked and a moment longer (REACT), leans out, is out by MOVE_T, and is clear
 * once the chaser has dropped back past its row (CLEAR_T: the lunge, and the fall back to the buddy's row).
 */
const REACT = 0.15;
const leanAt = (S) => followFor(S) + REACT;
const MOVE_T = 1.1;
const CLEAR_T = CHASE.tell + DASH + CHASE.back * Math.sqrt(CHASE.past / (CHASE.home + 30 + CHASE.past));
/** How far out of the lane's middle the buddy leans (world px): the lane and a ski, and a little more. */
const OUT = CHASE.hw + CHASE.hit + 4;

/**
 * Whether a lane at place a lies clear of the landing of a kicker the buddy is about to take (its line
 * or where it heads runs over the kicker: in the air it could not steer out), and of a boost pad it is
 * about to take after it has to lean out (one it reaches while it holds still it takes first). Over the
 * stretch the lane covers ahead of the buddy from now to the lunge's end (it runs from the bottom edge
 * to just past the buddy, and goes down the hill with it).
 */
export function laneClear(r, a) {
  const K = r.kid; const S = r.S; const v = Math.max(60, K.v);
  const z1 = K.z + v * (CHASE.tell + DASH) + CHASE.past;
  const ak = S.aAt(K.x, K.z);
  for (const kk of S.kickers) {
    const za = kk.z; const zb = kk.z + kk.air * v + 12;
    if (zb <= K.z || za >= z1 || (K.air > 0 && K.jump === kk)) continue; // (not the one it is flying off)
    if (Math.abs(kk.x - S.xAt(a, kk.z)) < kk.hw + 4 || Math.abs(kk.x - S.xAt(ak, kk.z)) < kk.hw + 4) return false;
  }
  const zp = K.z + v * (leanAt(S) - 0.1);
  for (const q of S.pads) {
    const za = q.z - q.rz; const zb = q.z + q.rz + 12;
    if (zb > zp && za < z1 && Math.abs(q.x - S.xAt(a, clamp((za + zb) / 2, zp, z1))) < q.hw + CHASE.hw + 6) return false;
  }
  return true;
}

/**
 * Whether the buddy can lean out to side s (-1 left, 1 right) of the lane and get through, h: how a
 * buddy holding still goes while the lane is marked (the lane stays at place h.a; the buddy's line is
 * h.line and it swings h.lo..h.hi px about it meanwhile). On the piste or the near half of its deep snow;
 * nothing to crash into (a tree, a rock, a log, the lava) between where it is and where it leans to while
 * it leans, nor there until the lunge has gone by and a moment more; inside an alley's walls all that
 * while; a crevasse row crossed on its bridge while it still holds its line, or far enough on to steer
 * back to the bridge after the lunge; and on the mud, its line out of the lane in time.
 */
function sideRoom(r, h, s) {
  const K = r.kid; const S = r.S; const F = r.F;
  // (its speed changes as it goes: chased it gathers speed toward the chase's, a turn or the deep snow
  // costs some: the stretch looked at is as far as it could get, a crevasse row as soon as it could be)
  const vt = S.pace * K.fac * K.gear.speed; const vh = Math.max(60, K.v, vt) * 1.04;
  const zAt = (t) => K.z + vh * t;
  // (across the hill as places, so that the stretch bends with the piste as the buddy's line does): where
  // it leans to (a ski's width either way), the band it covers on its way out, then out there
  const xl = S.xAt(h.a, K.z) + s * OUT;
  if (Math.abs(xl - S.center(K.z)) > S.pw(K.z) + S.dw(K.z) * 0.5) return false;
  const t0 = S.aAt(xl - 4, K.z); const t1 = S.aAt(xl + 4, K.z);
  const xk = S.xAt(h.line, K.z); const k0 = S.aAt(Math.min(K.x, xk + h.lo), K.z); const k1 = S.aAt(Math.max(K.x, xk + h.hi), K.z);
  const zm = zAt(MOVE_T); const ze = zAt(CLEAR_T + 0.25);
  const b0 = (z) => (z < zm ? Math.min(k0, t0) : t0); const b1 = (z) => (z < zm ? Math.max(k1, t1) : t1);
  const near = (x, m, z) => x + m > S.xAt(b0(z), z) && x - m < S.xAt(b1(z), z);
  for (let i = fromZ(S.things, K.z), q; (q = S.things[i]) && q.z < ze; i += 1) {
    if (q.r == null || q.lane != null) continue; // (a row under a big kicker's flight too: steering out, you do not fly)
    if (near(q.x, q.r + (q.hw || 0) + 6, q.z)) return false; // (a log lies across: its half width)
  }
  for (const q of S.lava) {
    if (q.z + q.rz < K.z || q.z - q.rz > ze) continue;
    for (let z = Math.max(K.z, q.z - q.rz); z <= Math.min(ze, q.z + q.rz); z += 4) if (near(q.x, q.rx * Math.sqrt(Math.max(0, 1 - ((z - q.z) / q.rz) ** 2)) + 4, z)) return false;
  }
  if (S.alleys.length) for (let z = K.z; z <= zAt(CLEAR_T + 0.5); z += 5 * F) {
    const w = S.wallAt(z); if (!Number.isFinite(w)) continue;
    const c = S.center(z); const m = w - ALLEY.body - 3;
    if (S.xAt(b0(z), z) < c - m || S.xAt(b1(z), z) > c + m) return false;
  }
  for (const q of S.cracks) {
    const d = q.z - K.z; if (d < -5) continue; if (d / vh > CLEAR_T + 2) break;
    const off = (aa) => { const x = S.xAt(aa, q.z); return aa > q.lo && aa < q.hi ? Math.max(0, Math.abs(x - q.bx) - (q.bw - 4)) : 0; };
    if (d < K.v * 0.85 * (leanAt(S) - 0.1)) { if (off(k0) > 0 || off(k1) > 0) return false; continue; } // (crossed while it holds still)
    const dx = Math.max(off(t0), off(t1));
    if (d / vh <= CLEAR_T) { if (off(k0) > 0 || off(k1) > 0 || dx > 0) return false; continue; } // (crossed as it leans)
    // (after the lunge: a moment to turn, then across at most one px for two down the hill)
    if (dx > 0 && d < vh * (CLEAR_T + 0.3) + 2 * dx) return false;
  }
  // out of the lane by a ski when the lunge comes (its steering played forward: round a bend it may not
  // keep up)
  const tc = CHASE.tell + DASH * CHASE.reach;
  if (!S.slip && r.holdStill(K, h.line, leanAt(S), CHASE.lead, { lane: h.a, s, out: CHASE.hit + 10, until: tc }).gap < CHASE.hit + 3) return false;
  if (S.slip) {
    // the mud: its line follows the finger late (MUD) and slides on the way it was going; the buddy
    // follows its line a moment behind (LOOK)
    // (the autopilot steers by a world x: its line slides the way it heads)
    const lane = S.xAt(h.a, K.z); let m = S.xAt(h.line, K.z) - lane; let u = r.o.auto ? K.v * Math.sin(K.head) : K.mpv * S.pw(K.z); let x = K.x - lane;
    const hold = m; const want = s * (CHASE.hit + 10); const dt = 1 / 60;
    for (let t = 0; t < tc; t += dt) {
      u += (MUD.om * MUD.om * ((t < leanAt(S) ? hold : want) - m) - 2 * MUD.damp * MUD.om * u) * dt; m += u * dt;
      x += ((m - x) * Math.max(60, K.v) * dt) / r.LOOK;
    }
    if (s * x < CHASE.hit + 3) return false;
  }
  return true;
}

/**
 * Whether a tell may begin now: the buddy can steer out of it (see the top): not in a chute or its way
 * in, not in the air (but for a flight's last moment) or up a ramp, not in a spin; the lane (where the buddy heads) not over a kicker or a
 * pad it is about to take; and room to lean out on at least one side (sideRoom).
 */
export function chaseRoom(r) {
  const K = r.kid; const S = r.S; const F = r.F;
  // (in the air only in the last moment of a flight: it lands before it has to lean out, and while it
  // holds still it would not steer anyway)
  if (K.lane || K.air > leanAt(S) - REACT || K.spin > 0 || K.done || K.ground > 0) return false;
  const v = Math.max(60, K.v); const z0 = K.z; const z1 = K.z + v * (CHASE.tell + DASH) + 20 * F;
  // a chute, or its way in (the buddy near the gap, or heading for it)
  for (const s of S.sections) {
    if (s.gate < z0 - 10 || s.z0 - 60 * F > z1) continue;
    if (Math.abs(K.x - s.line(clamp(K.z, s.z0, s.gate))) < s.hw + 40) return false;
  }
  const a = heading(r);
  if (!laneClear(r, a)) return false;
  // how a buddy holding still goes while the lane is marked: its line (its finger's place; the autopilot
  // steers by a world x, so where it is), and where the lane stays: it follows where the buddy heads,
  // where that lies clear, for its first moment (chaseStep; on the mud it stays where it is marked)
  const line = r.o.auto ? S.aAt(K.x, K.z) : S.slip ? K.mp : K.place;
  const h = { line, a, lo: 0, hi: 0 };
  if (followFor(S) > 0) {
    const at = { kid: { z: 0, x: 0, v: K.v }, S };
    Object.assign(h, r.holdStill(K, line, followFor(S), CHASE.lead, null, (q) => {
      const ah = clamp(S.aAt(q.x + Math.sin(q.head) * K.v * CHASE.lead, q.z + K.v * CHASE.lead), -1, 1);
      at.kid.z = q.z; at.kid.x = q.x; if (laneClear(at, ah)) h.lane = ah;
    }));
    h.a = h.lane ?? a;
  }
  return sideRoom(r, h, -1) || sideRoom(r, h, 1);
}

/** The chaser turns up: the fright. */
function appear(r) {
  const K = r.kid;
  const c = chaserFor(r.S.hill.id, r.o.season);
  r.chase = new Chase(c, { tell: CHASE.tell });
  // (it rears up behind the buddy and a little toward the piste's middle, where there is room)
  r.ch = { z: K.z - CHASE.home, x: K.x, lane: r.S.aAt(K.x, K.z), rise: 0, mode: 'rise', face: 1, side: r.S.aAt(K.x, K.z) > 0 ? -1 : 1, at: r.t, word: 0 };
  r.pop('!', K, '#ff8787', true);
  r.note(K, 'chaser', c.id);
  r.sound = 'drop'; r.buzz = 40;
}

/** One step of the chase (skirules.js step, after the riders). */
export function chaseStep(r, dt) {
  const K = r.kid;
  if (!r.chase) {
    if (r.chaseAt == null || K.z < r.chaseAt || K.done || r.phase !== 'play') return;
    appear(r);
    return;
  }
  const C = r.chase; const ch = r.ch; const S = r.S;
  if (C.phase === 'gone') return;
  if (C.phase === 'appear' || C.phase === 'chase') r.chasedT += dt; // (the slow clock: from the moment it shows until the bonk or the escape)
  // near the finish it gives up (between lunges): the chase is over before the line
  if ((C.phase === 'chase' || C.phase === 'appear') && (!C.attack || C.attack === 'back') && K.z > S.len - Math.max(60, K.v) * CHASE.end) {
    if (C.over()) { escaped(r); ch.mode = 'tired'; }
  }
  const said = C.step(dt, chaseRoom(r));
  if (said === 'tired') { escaped(r); ch.mode = 'tired'; }
  const home = K.z - CHASE.home;
  if (C.phase === 'appear') {
    ch.z = home; ch.x = lerp(ch.x, K.x + ch.side * 22, 1 - Math.exp(-dt * 4)); ch.rise = clamp((C.t - APPEAR_T * 0.35) / (APPEAR_T * 0.4), 0, 1); ch.mode = 'rise';
  } else if (C.phase === 'chase') {
    if (said === 'tell') { r.sound = 'kick'; ch.lane = heading(r); ch.locked = false; ch.word = r.t; ch.rel = -CHASE.home; }
    if (C.attack === 'tell') {
      // the lane follows where the buddy is heading for its first moment, then stays
      if (C.attackT < followFor(S)) { const a = heading(r); if (laneClear(r, a)) ch.lane = a; } else ch.locked = true;
      ch.z = home; ch.x = lerp(ch.x, laneX(r, home), 1 - Math.exp(-dt * 10)); ch.rise = 1; ch.mode = 'run';
    } else if (C.attack === 'dash') {
      // up the lane from behind, past the buddy
      const k = Math.min(1, C.attackT / DASH); const u = 1 - (1 - k) ** 2;
      const rel = -CHASE.home + (CHASE.home + CHASE.past) * u;
      const was = ch.rel ?? -CHASE.home; ch.z = K.z + rel; ch.rel = rel; ch.x = laneX(r, ch.z); ch.mode = 'lunge';
      if (!C.checked && was < 0 && rel >= 0) {
        if (Math.abs(K.x - laneX(r, K.z)) < CHASE.hit && K.air <= 0 && K.spin <= 0 && !K.lane) bonk(r);
        else dodged(r);
      }
      ch.backFrom = { rel, x: ch.x }; ch.side = Math.sign(ch.x - K.x) || (S.aAt(K.x, K.z) > 0 ? -1 : 1);
    } else if (C.attack === 'back') {
      // it swings a little to its side and drops back toward the camera: touching it then is a bonk too
      const k = Math.min(1, C.attackT / CHASE.back); const rel = lerp(ch.backFrom.rel, -CHASE.home - 30, k * k);
      const was = ch.rel ?? rel; ch.z = K.z + rel; ch.rel = rel; ch.x = ch.backFrom.x + ch.side * CHASE.swing * Math.sin(k * Math.PI * 0.5); ch.mode = 'back';
      if (was >= 0 && rel < 0 && Math.abs(K.x - ch.x) < CHASE.hit && K.air <= 0 && K.spin <= 0 && !K.lane) bonk(r);
      ch.rise = rel < -CHASE.home ? clamp(1 - (-CHASE.home - rel) / 30, 0, 1) : 1;
    } else {
      // between lunges: behind, at the bottom edge, following the buddy across
      ch.z = home; ch.x = lerp(ch.x, K.x, 1 - Math.exp(-dt * 2.5)); ch.rise = Math.min(1, ch.rise + dt * 3); ch.mode = 'run';
    }
  } else if (C.phase === 'cheer') {
    // beside the tumbling buddy, turned to it, laughing
    ch.z = K.z + 2; ch.x = lerp(ch.x, K.x + ch.side * 26, 1 - Math.exp(-dt * 8)); ch.face = -ch.side; ch.mode = 'laugh'; ch.rise = 1;
    // its laugh: once, and a second time only after the first has gone (a word shows 1.2 s)
    for (const at of LAUGH_AT) if (C.t >= at && C.t - dt < at) r.pop(C.c.laugh, { who: 'chaser' }, '#ffe066');
  } else if (C.phase === 'tired') {
    // once more at the bottom edge, puffing
    ch.z = home; ch.x = lerp(ch.x, K.x, 1 - Math.exp(-dt * 2)); ch.rise = Math.min(1, ch.rise + dt * 3); ch.mode = 'tired';
  } else if (C.phase === 'leave') {
    if (ch.mode === 'laugh' || ch.mode === 'flee') {
      // off into the trees, the way it faces away from the buddy
      const edge = S.center(ch.z) + ch.side * (S.pw(ch.z) + S.dw(ch.z) + 40);
      ch.mode = 'flee'; ch.face = ch.side; ch.z = K.z + 4; ch.x += clamp(edge - ch.x, -110 * dt, 110 * dt);
    } else {
      // tired: it sinks away out of the bottom edge
      ch.z = home; ch.mode = 'tired'; ch.rise = Math.max(0, ch.rise - dt * 1.2); ch.x = lerp(ch.x, K.x, 1 - Math.exp(-dt * 2));
    }
  }
}

/** The lunge got the buddy: the time goes up, a tumble (the clean-skiing rule from the start), it laughs. */
function bonk(r) {
  const K = r.kid; const C = r.chase; const ch = r.ch;
  C.hit();
  r.penalty += r.rule.hit; r.chasedT = Math.round(r.chasedT); // (whole seconds chased: the finish card's lines add up)
  r.tumble(K, `Bonk! +${r.rule.hit} s`);
  r.note(K, 'hit', 'chaser');
  ch.side = r.S.aAt(K.x, K.z) > -0.45 ? -1 : 1; ch.x = K.x + ch.side * 20; ch.z = K.z + 2; ch.face = -ch.side; ch.mode = 'laugh'; // (beside it, on the side with room, away from the boost button when it can)
  r.buzz = 90;
}

function dodged(r) {
  const K = r.kid;
  r.chase.dodged(); K.whoosh = 0.6;
  r.pop('Dodged!', K, '#b2f2bb', true); r.note(K, 'dodge'); r.sound = 'catch';
}

/** It gave up: time off. */
function escaped(r) {
  const C = r.chase; const K = r.kid;
  if (!C || C.escaped) return;
  C.escaped = true;
  r.penalty -= r.rule.escape; r.chasedT = Math.round(r.chasedT);
  r.pop(`You got away! -${r.rule.escape} s`, K, '#b2f2bb', true);
  r.pop(C.c.tired, { who: 'chaser' }, '#e9ecef');
  r.note(K, 'escape');
  r.sound = 'goal';
}

/** While it chases (not in a spin), the race is at its top speed at once. */
export const chased = (r) => !!r.chase?.fast;

/** The autopilot (checks): out of a lunge's lane, to the side it is on (or the one with room). */
export function chaseAim(r, p, aim) {
  const C = r.chase; if (!C || p !== r.kid || C.phase !== 'chase' || (C.attack !== 'tell' && C.attack !== 'dash')) return aim;
  const S = r.S; const z = p.z + 20 * r.F; const l0 = laneX(r, p.z); const l1 = laneX(r, z); const need = CHASE.hit + 10;
  // out to the side it is on (never across the lane), clear of the lane where it is and a little ahead
  // (the lane bends with the piste)
  let side = Math.sign(p.x - l0) || 1;
  const lo = S.center(z) - S.pw(z) - S.dw(z) * 0.5; const hi = S.center(z) + S.pw(z) + S.dw(z) * 0.5;
  const to = (sd) => (sd > 0 ? Math.max(l0, l1) + need : Math.min(l0, l1) - need);
  if (to(side) < lo || to(side) > hi) side = -side;
  const t = to(side);
  return side > 0 ? Math.max(aim, t) : Math.min(aim, t);
}

/** The buddy crossed the line with the chaser still behind (it gives up before that as a rule): it counts as getting away. */
export function chaseFinish(r) { if (r.chase?.over()) escaped(r); }
