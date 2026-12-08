// The Wild West's moving things (maplife.js runs them, one art pixel to one village pixel):
//
// - The Desert Flyer, a steam train, runs round the whole village on its loop: over the trestle,
//   through the tunnel under the big mesa, and back to wait at the depot. Tap it (or the depot)
//   and the buddy walks to the platform and hitches a ride round the loop in the open car; the
//   view follows along.
// - Now and then a cow wanders onto the bottom run and the train has to stop and whistle at it.
// - A bison grazes by the geyser. Every so often (or when tapped) it wanders onto the warm cone,
//   the ground rumbles, and WHOOSH: it is blasted high into the air, lands with a thud, and stands
//   wide-eyed and shivering for a while before hurrying away.
// - Tap the old mine and the buddy tiptoes in... and is chased right back out, at random, by the
//   old prospector ("Git outta my mine!"), a runaway mine cart, or a swarm of bats.
// - Horses in the corral, prairie dogs that pop up (and duck when the buddy comes near), vultures
//   circling over the gorge, and across the open strip above the gorge: the roadrunner with the
//   coyote behind it, a wild mustang herd and tumbleweeds.
//
// Taylor's rules: nothing ever runs on top of or through the train (whatever crosses the track
// waits until the train is well clear: clear()), and nothing moves between the flat ground and
// a mesa top.

import * as S from './westsprites.js';
import { sounds } from './fx.js';

const FPS = 12.5;
const SPEED = 42; // the train, village pixels a second
const CARS = [['loco', 0], ['tender', 31], ['gondola', 54], ['coach', 81], ['caboose', 108]]; // how far behind the engine's middle each car's middle rides
const RIDE_CAR = 2;
const BAND = 250; // the open strip between the town's track and the gorge: everything that crosses the map runs here
const VENT = { x: 124, y: 386 };
const DOOR = { x: 315, y: 488 };
const CART = [[315, 488], [306, 504], [286, 518], [258, 524]];
const PLATFORM = { x: 206, y: 198 };
const SAFE = { x: 228, y: 522 }; // where the buddy runs to, out of the mine (inside the loop: never across the track)
const DUST = '216,168,120';
// The bison, the geyser's column and their spray and words are drawn on a little canvas of their own
// over this box, stacked just over the red rock arch (z 386: the bottom of its slickrock), which
// stands right behind the geyser: on the main canvas, under every prop, they hid behind the arch.
const FRONT = { x: 0, y: 196, w: 260, h: 250, z: 392 };
const inFront = (x0, y0, x1, y1) => x0 >= FRONT.x && x1 <= FRONT.x + FRONT.w && y0 >= FRONT.y && y1 <= FRONT.y + FRONT.h;
const NEAR_GEYSER = (x, y) => x >= FRONT.x && x <= FRONT.x + FRONT.w && y >= 300 && y <= FRONT.y + FRONT.h;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Sprites, made once. */
let ART = null;
function art() {
  if (ART) return ART;
  const A = {
    locoSide: [0, 0.25, 0.5, 0.75].map((p) => S.locoSide(p)),
    side: { tender: S.tenderSide(), gondola: S.gondolaSide(), coach: S.coachSide(), caboose: S.cabooseSide() },
    end: {},
    bison: { graze: S.bisonSprite('graze'), shock: S.bisonSprite('shock'), fly: S.bisonSprite('fly'), run: [0, 1].map((f) => S.bisonSprite('run', f)) },
    tumble: [0, 1, 2, 3].map((q) => S.bisonTumble(q)),
    prospector: [0, 1].map((f) => S.prospector(f)),
    cart: [0, 1].map((f) => S.mineCart(f)),
    bat: [0, 1].map((f) => S.bat(f)),
    vulture: [0, 1].map((f) => S.vultureFly(f)),
    weed: [0, 1, 2, 3].map((f) => S.tumbleweed(f)),
    dog: S.prairieDog(),
    cow: [0, 1].map((f) => S.cow(f)),
    rr: [0, 1].map((f) => S.roadrunner(f)),
    coyote: [0, 1, 2].map((f) => S.coyote(f)),
    horse: S.HORSE_COATS.map((c) => S.HORSE_POSES.map((p) => S.horseSprite(c, p))),
  };
  for (const k of ['loco', 'tender', 'gondola', 'coach', 'caboose']) A.end[k] = { s: S.carEnd(k, 's'), n: S.carEnd(k, 'n') };
  ART = A;
  return A;
}

export function westLife(m) {
  const L = m.layout;
  if (!L?.rail) return { step() {}, draw() {} };
  const A = art();
  const act = () => m.act || null;

  // ---------- the railway ----------
  const RP = L.rail;
  const CUM = [0];
  for (let i = 1; i < RP.length; i += 1) CUM.push(CUM[i - 1] + Math.hypot(RP[i][0] - RP[i - 1][0], RP[i][1] - RP[i - 1][1]));
  const LOOP = CUM[CUM.length - 1];
  const at = (s) => {
    s = ((s % LOOP) + LOOP) % LOOP;
    let i = 1;
    while (i < CUM.length - 1 && CUM[i] < s) i += 1;
    const k = (s - CUM[i - 1]) / (CUM[i] - CUM[i - 1] || 1);
    const [x0, y0] = RP[i - 1]; const [x1, y1] = RP[i];
    return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, dx: x1 - x0, dy: y1 - y0 };
  };
  // where the train waits: its front just past the depot's platform, heading east on the top run
  const STOP = (() => {
    let best = 0; let bd = 1e9;
    for (let s = 0; s < LOOP; s += 1) {
      const p = at(s);
      if (p.dx > 0 && Math.abs(p.y - 208) < 4) { const d = Math.abs(p.x - 262) + Math.abs(p.y - 208) * 4; if (d < bd) { bd = d; best = s; } }
    }
    return best;
  })();
  // under the big mesa (the tunnel): the train can't be seen there
  const big = L.mesas?.[0];
  const hole = big?.holes?.find((h) => h.kind === 'tunnel');
  const hidden = (x, y) => !!big && x > (hole ? hole.x - 10 : 360) && x < (hole ? hole.x + hole.w + 10 : 400) && y > big.top - 2 && y < big.base - 4;
  // where the track crosses a row (y)
  const crossings = (y) => {
    const out = [];
    for (let i = 1; i < RP.length; i += 1) {
      const [x0, y0] = RP[i - 1]; const [x1, y1] = RP[i];
      if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) out.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
    return out;
  };

  const s = {
    view: { top: 0, bottom: m.ah }, t: 0,
    train: { s: STOP - 300, wait: 0, puff: 0, lap: 0, rider: false, want: false },
    cow: { on: false, s: 0, phase: '', t: 0, x: 0, y: 0, laps: 0 },
    bison: { x: 168, y: 398, dir: -1, mood: 'graze', phase: 'graze', t: 0, yo: 0, vy: 0, timer: 9 },
    column: 0, shake: 0,
    mine: { phase: 'idle', t: 0, kind: '', last: '', foe: null, bats: [], cart: null },
    vul: [{ a: 0, r: 34, cx: 312, cy: 262, s: 0.45 }, { a: 2.6, r: 24, cx: 340, cy: 286, s: -0.6 }],
    horses: [[346, 176, 0], [372, 185, 1], [394, 164, 2]].map(([x, y, z]) => ({ x, y, z, coat: z, dir: z ? -1 : 1, tx: x, ty: y, moving: false, t: 2 + z * 2, graze: !z })),
    dogs: (L.props || []).filter((p) => p.kind === 'mound').map((p, i) => ({ x: p.x, y: p.y, up: 0, t: rand(0, 5) + i })),
    rr: { on: false, x: 0, cx: 0, y: BAND, sat: 0, next: 18 },
    herd: { on: false, x: 0, y: BAND + 4, next: 30 },
    weed: { on: false, x: 0, y: BAND + 2, t: 0, next: 6, a: 0 },
    parts: [], bubble: null,
  };
  const inView = (y, pad = 30) => y > s.view.top - pad && y < s.view.bottom + pad;
  const say = (name, y, ...args) => { if (inView(y)) sounds[name]?.(...args); };
  const puff = (x, y, o = {}) => s.parts.push({ front: o.front ?? NEAR_GEYSER(x, y), x, y, vx: o.vx ?? rand(-3, 3), vy: o.vy ?? rand(-20, -14), r: o.r ?? 2, gr: o.gr ?? 3, life: o.life ?? 1.6, t: 0, c: o.c || '255,255,255', a: o.a ?? 0.85, g: o.g || 0 });
  const talk = (text, x, y, d = 1.8) => { s.bubble = { text, x, y, t: d }; };

  // is a row clear of the train for the next `secs` seconds? (nothing ever runs over the train)
  const clear = (y, secs) => {
    const xs = crossings(y);
    const T = s.train;
    const stopped = s.cow.on && s.cow.phase !== 'leave';
    for (let t = 0; t <= secs; t += 0.25) {
      const s0 = stopped ? T.s : T.s + SPEED * Math.max(0, t - Math.max(0, T.wait));
      for (let k = 0; k <= 110; k += 10) { const p = at(s0 - k); if (Math.abs(p.y - y) < 30 && xs.some((cx) => Math.abs(cx - p.x) < 40)) return false; }
    }
    return true;
  };

  // ---------- the buddy (village.js lends the actor its buddy: m.act) ----------
  const buddyAt = () => m.buddy?.() || { x: -999, y: -999 };
  const look = (cls, on) => act()?.look?.(cls, on);
  const busy = () => s.train.want || s.train.rider || s.mine.phase !== 'idle';
  const rideOff = () => {
    const T = s.train;
    T.rider = false; T.want = false;
    look('v-riding', false); look('v-gone', false);
    act()?.put?.(PLATFORM.x, PLATFORM.y);
  };
  const wantRide = () => {
    const T = s.train;
    if (T.rider || T.want || s.mine.phase !== 'idle' || !act()) return false;
    T.want = true; T.ready = false; T.wantAt = s.t;
    act().walk(PLATFORM.x, PLATFORM.y, () => { T.ready = true; });
    return true;
  };

  // ---------- the train ----------
  // the rider sits in the open car (village.js draws the buddy; the actor moves it along)
  const seat = () => {
    const T = s.train;
    if (!T.rider) return;
    const p = at(T.s - CARS[RIDE_CAR][1]);
    const side = Math.abs(p.dx) >= Math.abs(p.dy);
    act()?.put?.(p.x, p.y + (side ? -9 : -12), p.dx < 0 ? -1 : 1);
    look('v-riding', true);
    look('v-gone', hidden(p.x, p.y));
  };
  const stepTrain = (dt) => { moveTrain(dt); seat(); };
  const moveTrain = (dt) => {
    const T = s.train;
    T.puff += dt * (T.wait > 0 ? 0.6 : 2.2);
    // the kid sent the buddy somewhere else instead: no ride after all
    if (T.want && !T.ready) {
      const b = buddyAt();
      if (Math.hypot(b.x - PLATFORM.x, b.y - PLATFORM.y) < 12) T.ready = true;
      else if (s.t - T.wantAt > 45000) T.want = false;
    }
    if (T.wait > 0) {
      T.wait -= dt;
      if (T.want && T.ready && !T.rider) { T.rider = true; T.want = false; T.lap = 0; say('chime', 208); }
      else if (T.rider && T.lap > 0 && T.wait < 2.2) rideOff();
      if (T.wait <= 0) say('whistle', 208);
      return;
    }
    const C = s.cow;
    if (C.on) {
      const gap = (((C.s - T.s) % LOOP) + LOOP) % LOOP;
      if (C.phase === 'stand' && gap < 40) { C.phase = 'blocked'; C.t = 0; say('whistle', C.y); }
      if (C.phase === 'blocked') {
        C.t += dt;
        if (C.t > 1.4 && !C.mooed) { C.mooed = true; talk('Moo.', C.x + 6, C.y - 26, 1.4); say('moo', C.y); }
        if (C.t > 2.4) { C.phase = 'leave'; C.t = 0; }
        return;
      }
      if (C.phase === 'leave') { C.t += dt; C.y += 7 * dt; if (C.t < 2.5) return; if (C.t > 9) C.on = false; }
    }
    const before = ((T.s % LOOP) + LOOP) % LOOP;
    T.s += SPEED * dt;
    const after = ((T.s % LOOP) + LOOP) % LOOP;
    const crossed = (before < STOP && after >= STOP) || (before > after && (STOP >= before || STOP < after));
    if (crossed) {
      T.wait = 5; T.lap += 1; C.laps += 1;
      if (!C.on && C.laps % 3 === 2) placeCow();
      say('bell', 208);
    }
    if (Math.random() < dt * 7) {
      const p = at(T.s);
      if (!hidden(p.x, p.y)) puff(p.x + Math.sign(p.dx) * 6, p.y - (Math.abs(p.dx) > Math.abs(p.dy) ? 24 : p.dy > 0 ? 6 : 28), { vx: -Math.sign(p.dx) * 10 + rand(-2, 2) });
    }
  };
  const placeCow = () => {
    // a spot on the bottom run, about halfway round from the depot
    const C = s.cow;
    C.s = (STOP + LOOP * 0.55) % LOOP;
    const p = at(C.s);
    Object.assign(C, { x: p.x, y: p.y + 2, on: true, phase: 'stand', t: 0, mooed: false });
  };

  // ---------- the bison of the geyser ----------
  const geyserGo = (byTap) => {
    const B = s.bison;
    if (B.phase !== 'graze' && B.phase !== 'away') return;
    if (B.phase === 'away' || Math.abs(B.x - VENT.x) > 70) { // no bison near: a little sputter
      for (let i = 0; i < 8; i += 1) puff(VENT.x + rand(-3, 3), VENT.y, { vy: rand(-30, -20) });
      if (byTap) say('fizz', VENT.y);
      return;
    }
    B.phase = 'walk'; B.t = 0;
  };
  const stepBison = (dt) => {
    const B = s.bison;
    B.t += dt;
    if (B.phase === 'graze') { B.timer -= dt; if (B.timer < 0) { B.timer = rand(14, 24); geyserGo(false); } }
    else if (B.phase === 'walk') {
      B.dir = VENT.x < B.x ? -1 : 1;
      B.x += Math.sign(VENT.x - B.x) * Math.min(Math.abs(VENT.x - B.x), 14 * dt);
      B.y += (VENT.y + 3 - B.y) * Math.min(1, dt * 2);
      if (Math.abs(B.x - VENT.x) < 1) { B.phase = 'rumble'; B.t = 0; say('rumble', VENT.y); }
    } else if (B.phase === 'rumble') {
      s.shake = 0.8;
      if (Math.random() < dt * 14) puff(VENT.x + rand(-4, 4), VENT.y - 2, { vy: rand(-24, -10) });
      if (B.t > 1.8) { B.phase = 'blast'; B.t = 0; say('geyser', VENT.y); }
    } else if (B.phase === 'blast') {
      s.column = Math.min(150, s.column + dt * 600); B.yo = -s.column + 6; B.mood = 'fly';
      if (B.t > 1.6) { B.phase = 'fall'; B.t = 0; B.vy = 0; }
    } else if (B.phase === 'fall') {
      s.column = Math.max(0, s.column - dt * 120);
      B.vy += 260 * dt; B.yo = Math.min(0, B.yo + B.vy * dt);
      if (B.yo >= 0) {
        B.phase = 'shock'; B.t = 0; B.mood = 'shock';
        for (let i = 0; i < 12; i += 1) puff(B.x + rand(-12, 12), B.y, { vy: rand(-10, -4), vx: rand(-15, 15), c: DUST, life: 0.9 });
        say('thud', B.y);
      }
    } else if (B.phase === 'shock') {
      s.column = Math.max(0, s.column - dt * 120);
      if (Math.random() < dt * 3) puff(B.x + rand(-7, 7), B.y - 20, { r: 1, gr: 2, vy: -8, life: 1 });
      if (B.t > 4.2 && !B.mooed) { B.mooed = true; talk('Moo?', B.x + 8, B.y - 30, 1.2); say('moo', B.y); }
      // shivering: little drops shaken off
      if (Math.random() < dt * 6) puff(B.x + rand(-9, 9), B.y - 14, { r: 0.7, gr: 0, vy: 10, vx: 0, life: 0.6, g: 40, c: '160,210,240', a: 1 });
      if (B.t > 5.5) { B.mooed = false; B.phase = 'away'; B.t = 0; B.mood = 'run'; B.dir = -1; }
    } else if (B.phase === 'away') {
      if (B.x > -40) { B.x -= 52 * dt; if (Math.random() < dt * 10) puff(B.x + 12, B.y - 2, { c: DUST, vy: -3, vx: 10, life: 0.7 }); }
      if (B.t > 12) { Object.assign(B, { phase: 'back', t: 0, x: -30, y: 400, dir: 1, mood: 'run' }); }
    } else if (B.phase === 'back') {
      B.x += 12 * dt;
      if (B.x >= 168) Object.assign(B, { x: 168, phase: 'graze', mood: 'graze', timer: rand(10, 18) });
    }
  };

  // ---------- the mine ----------
  const KINDS = ['prospector', 'cart', 'bats'];
  const mineGo = () => {
    const M = s.mine;
    if (M.phase !== 'idle' || s.train.want || s.train.rider || !act()) return false;
    let k = pick(KINDS);
    if (k === M.last) k = KINDS[(KINDS.indexOf(k) + 1 + Math.floor(Math.random() * 2)) % 3];
    Object.assign(M, { kind: k, last: k, phase: 'walk', t: 0 });
    act().walk(DOOR.x - 4, DOOR.y + 12, () => { if (M.phase === 'walk') { M.phase = 'in'; M.t = 0; } });
    return true;
  };
  const cartAt = (d) => {
    let left = d;
    for (let i = 1; i < CART.length; i += 1) {
      const l = Math.hypot(CART[i][0] - CART[i - 1][0], CART[i][1] - CART[i - 1][1]);
      if (left <= l) return [CART[i - 1][0] + ((CART[i][0] - CART[i - 1][0]) * left) / l, CART[i - 1][1] + ((CART[i][1] - CART[i - 1][1]) * left) / l];
      left -= l;
    }
    return CART[CART.length - 1];
  };
  const CART_LEN = CART.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - CART[i][0], q[1] - CART[i][1]), 0);
  const stepMine = (dt) => {
    const M = s.mine;
    M.t += dt;
    if (M.phase === 'walk' && M.t > 12) { M.phase = 'idle'; return; } // never got there
    if (M.phase === 'in') {
      // a step in, and gone into the dark
      if (M.t > 0.3) look('v-gone', true);
      if (M.t > 0.3) { M.phase = 'dark'; M.t = 0; }
    } else if (M.phase === 'dark') {
      look('v-gone', true);
      if (M.t > 0.5 && !M.dots) { M.dots = true; talk('...', DOOR.x, DOOR.y - 40, 1.2); }
      if (M.t > 2.1) {
        M.dots = false; M.phase = 'out'; M.t = 0;
        act()?.put?.(DOOR.x, DOOR.y + 4, -1);
        look('v-gone', false);
        look('scared', true);
        if (M.kind === 'prospector') {
          M.foe = { x: DOOR.x, y: DOOR.y + 2 };
          talk('Git outta my mine!', DOOR.x - 10, DOOR.y - 32, 2.4);
          say('grumble', DOOR.y);
          act()?.run?.(SAFE.x, SAFE.y);
        } else if (M.kind === 'cart') {
          M.cart = { d: 0, crash: false };
          look('v-riding', true);
          say('rattle', DOOR.y);
        } else {
          M.bats = Array.from({ length: 12 }, (_, i) => ({ a: i * 0.52, r: rand(8, 18), s: rand(1, 2), free: 0 }));
          say('bats', DOOR.y);
          act()?.run?.(SAFE.x, SAFE.y);
        }
      }
    } else if (M.phase === 'out') {
      const b = buddyAt();
      if (M.kind !== 'cart' && Math.random() < dt * 8) puff(b.x, b.y, { c: DUST, vy: -3, vx: 0, life: 0.5, r: 1 });
      if (M.foe) {
        const f = M.foe;
        if (M.t < 1.6) { f.x += (b.x + 18 - f.x) * dt * 1.4; f.y += (b.y - 2 - f.y) * dt * 1.4; } else { f.x += (DOOR.x - f.x) * dt * 1.5; f.y += (DOOR.y + 2 - f.y) * dt * 1.5; if (M.t > 3.4) M.foe = null; }
      }
      if (M.cart) {
        const C = M.cart;
        C.d = Math.min(CART_LEN, C.d + dt * 70);
        const [px, py] = cartAt(C.d);
        C.x = px; C.y = py;
        if (!C.crash) act()?.put?.(px, py - 6, -1);
        if (C.d >= CART_LEN && !C.crash) {
          C.crash = true;
          look('v-riding', false);
          talk('CLANG!', px, py - 26, 1.6);
          say('clang', py);
          for (let i = 0; i < 10; i += 1) puff(px, py - 4, { c: '246,208,74', vy: rand(-40, -20), vx: rand(-20, 20), r: 1, gr: 0, life: 0.8, g: 60 });
          act()?.run?.(SAFE.x, SAFE.y);
        }
      }
      for (const bt of M.bats) { bt.a += dt * 7 * bt.s; if (M.t > 2.2) bt.free += dt; }
      if (M.t > 5) {
        Object.assign(M, { phase: 'idle', t: 0, foe: null, bats: [], cart: null });
        look('scared', false); look('v-riding', false);
      }
    }
  };

  // ---------- the crossers: the roadrunner and the coyote, the mustangs, tumbleweeds ----------
  const stepCrossers = (dt) => {
    const R = s.rr;
    R.next -= dt;
    if (!R.on && R.next < 0) {
      if (!clear(BAND, 14)) R.next = 1;
      else { Object.assign(R, { on: true, x: -20, cx: -90, sat: 0 }); talk('Meep meep!', 40, R.y - 26, 1.4); say('meep', R.y); }
    }
    if (R.on) {
      R.x += 150 * dt;
      if (R.sat === 0) {
        R.cx += 95 * dt;
        if (R.cx > 250) { R.sat = 0.01; for (let i = 0; i < 8; i += 1) puff(R.cx, R.y, { c: DUST, vy: -4, vx: rand(-10, 10), life: 0.8 }); }
      } else { R.sat += dt; if (R.sat > 2.4) R.cx -= 40 * dt; }
      if (R.x > m.aw + 30 && R.cx < -30) { R.on = false; R.next = rand(25, 45); }
    }
    const H = s.herd;
    H.next -= dt;
    if (!H.on && H.next < 0) {
      if (!clear(H.y, 9)) H.next = 1;
      else { H.on = true; H.x = m.aw + 22; say('gallop', H.y); }
    }
    if (H.on) {
      H.x -= 90 * dt;
      if (Math.random() < dt * 30) puff(H.x + rand(40, 190), H.y + 4, { c: DUST, vy: -6, vx: 20, r: 2, gr: 4, life: 1.2, a: 0.6 });
      if (H.x < -190) { H.on = false; H.next = rand(40, 60); }
    }
    const W = s.weed;
    W.next -= dt;
    if (!W.on && W.next < 0) { if (clear(W.y, 18)) Object.assign(W, { on: true, x: -16, t: 0 }); else W.next = 2; }
    if (W.on) { W.t += dt; W.x += 30 * dt; W.a += dt * 6; if (W.x > m.aw + 22) { W.on = false; W.next = rand(8, 18); } }
  };

  const stepLittle = (dt) => {
    for (const v of s.vul) v.a += dt * v.s;
    const b = buddyAt();
    for (const d of s.dogs) {
      d.t -= dt;
      const near = Math.hypot(b.x - d.x, b.y - d.y) < 46;
      if (near) d.up = Math.max(0, d.up - dt * 8);
      else if (d.t < 0) { d.up = Math.min(1.2, d.up + dt * 4); if (d.t < -3) d.t = rand(2, 8); } else d.up = Math.max(0, d.up - dt * 3);
    }
    for (const h of s.horses) {
      h.t -= dt;
      if (h.t < 0) { h.tx = 342 + h.z * 17 + rand(0, 22); h.ty = rand(160, 185); h.t = rand(4, 10); h.graze = Math.random() < 0.45; }
      const dx = h.tx - h.x; const dy = h.ty - h.y; const d = Math.hypot(dx, dy);
      h.moving = d > 1;
      if (h.moving) { h.x += (dx / d) * Math.min(d, 18 * dt); h.y += (dy / d) * Math.min(d, 18 * dt); if (Math.abs(dx) > 1) h.dir = Math.sign(dx); }
    }
    if (s.column <= 0 && Math.random() < dt * 1.5) puff(VENT.x + rand(-2, 2), VENT.y - 2, { vy: -8, r: 1, gr: 3, life: 2, a: 0.5 });
    s.shake = Math.max(0, s.shake - dt * 2);
    for (let i = s.parts.length - 1; i >= 0; i -= 1) {
      const q = s.parts[i];
      q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt;
      if (q.t > q.life) s.parts.splice(i, 1);
    }
    if (s.parts.length > 260) s.parts.splice(0, s.parts.length - 260);
    if (s.bubble) { s.bubble.t -= dt; if (s.bubble.t <= 0) s.bubble = null; }
  };

  // ---------- drawing ----------
  const img = (ctx, im, x, y, flip = false) => {
    if (!im) return;
    if (!flip) { ctx.drawImage(im, Math.round(x), Math.round(y)); return; }
    ctx.save(); ctx.translate(Math.round(x) + im.width, Math.round(y)); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore();
  };
  const drawCar = (ctx, kind, sAt) => {
    const p = at(sAt);
    if (hidden(p.x, p.y)) return;
    const side = Math.abs(p.dx) >= Math.abs(p.dy);
    if (side) {
      const im = kind === 'loco' ? A.locoSide[Math.floor(s.train.puff * 4) % 4] : A.side[kind];
      img(ctx, im, p.x - Math.round(im.width / 2), p.y + 8 - im.height, p.dx < 0);
    } else {
      const im = A.end[kind][p.dy < 0 ? 'n' : 's'];
      img(ctx, im, p.x - 12, p.y - Math.round(im.height / 2) - 6);
    }
  };
  const disc = (ctx, x, y, r) => {
    const R = Math.max(0.6, r);
    for (let j = -Math.floor(R); j <= Math.floor(R); j += 1) {
      const h = Math.floor(Math.sqrt(R * R - j * j));
      ctx.fillRect(Math.round(x - h), Math.round(y + j), h * 2 + 1, 1);
    }
  };

  /** Where the bison's picture goes this frame (its picture, and its top-left corner). */
  const bisonPic = (frame, now) => {
    const B = s.bison;
    const flying = B.phase === 'blast' || B.phase === 'fall';
    const bim = flying ? A.tumble[Math.floor(now / 110) % 4] : B.mood === 'run' ? A.bison.run[Math.floor(now / 120) % 2] : A.bison[B.mood === 'fly' ? 'fly' : B.mood === 'shock' ? 'shock' : 'graze'];
    const jit = B.phase === 'shock' ? (frame % 2 ? 1 : -1) : 0;
    const bx = Math.round(B.x) + jit; const by = Math.round(B.y + B.yo);
    return { bim, x: bx - Math.round(bim.width / 2), y: flying ? by - Math.round(bim.height / 2) - 12 : by - 30 };
  };
  /** Is the bison (and the column) drawn in front of the arch? Yes while all of it is in FRONT's box. */
  let lastFrame = 0;
  const bisonFront = () => {
    const p = bisonPic(lastFrame, lastFrame * (1000 / FPS));
    return inFront(p.x - 2, p.y - 2, p.x + p.bim.width + 2, p.y + p.bim.height + 2);
  };
  const bubbleFront = () => NEAR_GEYSER(s.bubble.x, s.bubble.y);
  /** The bison, and the geyser's column. */
  const drawBison = (ctx, frame, now) => {
    const B = s.bison;
    if (s.column > 0) {
      for (let yy = 0; yy < s.column; yy += 1) {
        const w = 4 + Math.sin(yy / 5 + now / 60) * 1.5 + (yy > s.column - 14 ? (yy - s.column + 14) * 0.6 : 0);
        for (let xx = -Math.round(w); xx <= Math.round(w); xx += 1) {
          const r = Math.random();
          ctx.fillStyle = r < 0.2 ? '#bfe6f6' : r < 0.6 ? '#ffffff' : '#e2f4fc';
          ctx.fillRect(Math.round(VENT.x + xx), Math.round(VENT.y - yy), 1, 1);
        }
      }
      for (let i = 0; i < 4; i += 1) puff(VENT.x + rand(-8, 8), VENT.y - s.column + 4, { vx: rand(-25, 25), vy: rand(-10, 10), r: 1, gr: 1.5, life: 0.8, g: 50, c: '226,244,252', front: true });
    }
    if (B.x > -60) {
      const p = bisonPic(frame, now);
      img(ctx, p.bim, p.x, p.y, B.dir < 0);
    }
  };
  /** A word or two, in a little box. */
  const drawBubble = (ctx) => {
    const Bb = s.bubble;
    ctx.font = '10px "Jersey 10", monospace';
    const w = Math.ceil(ctx.measureText(Bb.text).width) + 8;
    const bx = Math.max(2, Math.min(m.aw - 2 - w, Math.round(Bb.x - w / 2))); const by = Math.round(Bb.y - 12);
    ctx.fillStyle = '#2a1a26'; ctx.fillRect(bx - 1, by - 1, w + 2, 14);
    ctx.fillStyle = '#fff8e8'; ctx.fillRect(bx, by, w, 12);
    ctx.fillStyle = '#2a1a26'; ctx.fillText(Bb.text, bx + 4, by + 9);
  };

  return {
    get state() { return s; },
    busy,
    step(t, view) {
      const dt = s.t ? Math.min(0.2, (t - s.t) / 1000) : 1 / FPS;
      s.t = t;
      if (view) s.view = view;
      stepTrain(dt); stepBison(dt); stepMine(dt); stepCrossers(dt); stepLittle(dt);
    },
    draw(ctx, frame) {
      lastFrame = frame;
      const now = frame * (1000 / FPS);
      ctx.save();
      if (s.shake > 0) ctx.translate(frame % 2 ? 1 : -1, 0);
      // vulture shadows on the ground
      ctx.fillStyle = 'rgba(40,10,20,0.2)';
      for (const v of s.vul) { const vx = v.cx + Math.cos(v.a) * v.r; const vy = v.cy + Math.sin(v.a) * v.r * 0.5; for (let j = -2; j <= 2; j += 1) ctx.fillRect(Math.round(vx - 11 + Math.abs(j) * 3), Math.round(vy + 44 + j), 22 - Math.abs(j) * 6, 1); }
      // prairie dogs (only the part above the burrow)
      for (const d of s.dogs) {
        if (d.up <= 0.1) continue;
        const h = Math.round(14 * Math.min(1, d.up));
        ctx.save(); ctx.beginPath(); ctx.rect(d.x - 8, d.y - 16, 16, 16); ctx.clip();
        ctx.drawImage(A.dog, d.x - 7, d.y - h - 1);
        ctx.restore();
      }
      // horses in the corral
      for (const h of [...s.horses].sort((a, b) => a.y - b.y)) {
        const pose = h.moving ? 1 + (Math.floor(now / 130) % 4) : h.graze ? 9 : 0;
        img(ctx, A.horse[h.coat][pose], h.dir < 0 ? h.x - 24 : h.x - 20, h.y - 31, h.dir < 0);
      }
      if (!bisonFront()) drawBison(ctx, frame, now);
      // the mine's goings-on
      const M = s.mine;
      if (M.cart) {
        const C = M.cart; const im = A.cart[frame % 2];
        ctx.save(); ctx.translate(Math.round(C.x ?? CART[0][0]), Math.round(C.y ?? CART[0][1]));
        if (C.crash) ctx.rotate(-Math.PI / 2);
        ctx.scale(-1, 1); ctx.drawImage(im, -12, -14); ctx.restore();
      }
      if (M.foe) { const b = buddyAt(); img(ctx, A.prospector[Math.floor(now / 140) % 2], M.foe.x - 13, M.foe.y - 26, M.foe.x > b.x); }
      if (M.bats.length) {
        const b = buddyAt();
        for (const bt of M.bats) { const bx = b.x + Math.cos(bt.a) * bt.r + bt.free * 40 * bt.s; const by = b.y - 20 + Math.sin(bt.a * 1.3) * bt.r * 0.5 - bt.free * 90 * bt.s; ctx.drawImage(A.bat[Math.floor(now / 90 + bt.r) % 2], Math.round(bx - 7), Math.round(by - 5)); }
      }
      // the train, back to front so the cars sit right
      CARS.map(([k, off]) => [k, s.train.s - off]).sort((a, b) => at(a[1]).y - at(b[1]).y).forEach(([k, sAt]) => drawCar(ctx, k, sAt));
      // the cow, the roadrunner and the coyote, the mustangs, the tumbleweed
      const C = s.cow;
      if (C.on) ctx.drawImage(A.cow[C.phase === 'leave' ? Math.floor(now / 300) % 2 : 0], Math.round(C.x - 18), Math.round(C.y - 22));
      const R = s.rr;
      if (R.on) {
        ctx.drawImage(A.rr[Math.floor(now / 60) % 2], Math.round(R.x - 15), Math.round(R.y - 19));
        const cim = A.coyote[R.sat > 0 && R.sat < 2.4 ? 2 : Math.floor(now / 110) % 2];
        img(ctx, cim, R.cx - 17, R.y - 17, R.sat > 2.4);
      }
      const H = s.herd;
      if (H.on) for (let i = 0; i < 5; i += 1) img(ctx, A.horse[i % A.horse.length][5 + ((Math.floor(now / 85) + i) % 4)], H.x + i * 31 + (i % 2) * 6 - 24, H.y + (i % 2) * 6 - 31, true);
      const W = s.weed;
      if (W.on) ctx.drawImage(A.weed[Math.floor(W.a) % 4], Math.round(W.x - 8), Math.round(W.y - 14 - Math.abs(Math.sin(W.t * 5)) * 6));
      // steam, dust and spray
      for (const q of s.parts) {
        if (q.front) continue; // drawn by drawFront
        const k = q.t / q.life;
        ctx.fillStyle = `rgba(${q.c},${(q.a * (1 - k)).toFixed(3)})`;
        disc(ctx, q.x, q.y, q.r + q.gr * k);
      }
      // vultures
      for (const v of s.vul) { const vx = v.cx + Math.cos(v.a) * v.r; const vy = v.cy + Math.sin(v.a) * v.r * 0.5; ctx.drawImage(A.vulture[Math.floor(now / 600 + v.r) % 2], Math.round(vx - 18), Math.round(vy - 8)); }
      // a word or two
      if (s.bubble && !bubbleFront()) drawBubble(ctx);
      ctx.restore();
    },
    front: FRONT,
    /** What stands in front of the arch (see FRONT): the bison, the column, their spray, a word. */
    drawFront(ctx, frame) {
      const now = frame * (1000 / FPS);
      ctx.save();
      if (s.shake > 0) ctx.translate(frame % 2 ? 1 : -1, 0);
      if (bisonFront()) drawBison(ctx, frame, now);
      for (const q of s.parts) {
        if (!q.front) continue;
        const k = q.t / q.life;
        ctx.fillStyle = `rgba(${q.c},${(q.a * (1 - k)).toFixed(3)})`;
        disc(ctx, q.x, q.y, q.r + q.gr * k);
      }
      if (s.bubble && bubbleFront()) drawBubble(ctx);
      ctx.restore();
    },
    /** A tap (map coords): the mine, the geyser, the train or the depot, a vulture. */
    poke(x, y) {
      const T = s.train;
      // riding, every tap toots the whistle (and the buddy stays on)
      if (T.rider) { const p = at(T.s); talk('Toot toot!', p.x, p.y - 30, 1); say('whistle', p.y); return true; }
      if (s.mine.phase !== 'idle' && s.mine.phase !== 'walk') return true;
      if (Math.hypot(x - DOOR.x, y - (DOOR.y - 16)) < 22) return mineGo();
      if (Math.hypot(x - VENT.x, y - (VENT.y + 6)) < 24) { geyserGo(true); return true; }
      const B = s.bison;
      if (B.phase === 'graze' && Math.abs(x - B.x) < 18 && y > B.y - 30 && y < B.y + 4) { geyserGo(true); return true; }
      for (const [, off] of CARS) { const p = at(T.s - off); if (!hidden(p.x, p.y) && Math.hypot(x - p.x, y - (p.y - 8)) < 20) { wantRide(); return true; } }
      if (x > 152 && x < 218 && y > 156 && y < 192) { wantRide(); return true; } // the depot
      for (const v of s.vul) { const vx = v.cx + Math.cos(v.a) * v.r; const vy = v.cy + Math.sin(v.a) * v.r * 0.5; if (Math.hypot(x - vx, y - vy) < 16) { talk('Squawk!', vx, vy - 14, 1.2); say('squawk', vy); return true; } }
      return false;
    },
    /** For previews and tests: start one of the goings-on now. */
    show(what, kind) {
      if (what === 'ride') return wantRide();
      if (what === 'mine') { const ok = mineGo(); if (ok && kind) s.mine.kind = kind; return ok; }
      if (what === 'geyser') { Object.assign(s.bison, { phase: 'graze', x: 168, y: 398, mood: 'graze' }); geyserGo(true); return true; }
      if (what === 'cow') { s.cow.laps = 1; placeCow(); return true; }
      if (what === 'rr') { s.rr.next = 0; return true; }
      if (what === 'herd') { s.herd.next = 0; return true; }
      if (what === 'weed') { s.weed.next = 0; return true; }
      return false;
    },
    quiet() {},
  };
}
