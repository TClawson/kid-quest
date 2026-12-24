// The playground screen: a full-screen field where the kid's buddy plays a
// game (see play.js) with a visiting buddy. Opened from a visitor on the map.
import { Play, GAME_NAMES } from './play.js';
import { Hockey } from './hockey.js';
import { Fishing } from './fishing.js';
import { Football } from './football.js';
import { Bike } from './bike.js';
import { Sledding } from './sledding.js';
import { SkiRace } from './skirace.js';
import { PhotoTrain } from './phototrain.js';
import { Dig } from './dig.js';
import { fieldLook } from './fieldlooks.js';

let open = null;

// A round counts as one of the day's games only once the kid has been in it this long (Taylor,
// 2026-12-16: a game tried for a moment and left doesn't use one up). The time is the game's own
// clock: it runs while a round is played and on its end screen. Short rounds played one after
// another add up (a round that hasn't counted yet carries its seconds into the next).
export const PLAYED_SECONDS = 15;

/** Pixel size for the screen: buddies about a sixth of the short side tall. */
function layout(vw, vh) {
  const S = Math.max(2, Math.round(Math.min(vw, vh) / 130));
  const W = Math.ceil(vw / S); // (a little more than fits, cut at the edges: no thin line of the edge color round the game)
  // tall phones: keep the field a sensible shape, centered on the screen
  const H = Math.min(Math.ceil(vh / S), Math.round(W * 1.15));
  return { S, W, H };
}

/**
 * opts: { kid, visitor: { buddy, name, gear }, kind, best, sounds, onScore(score): a new best, onOver(score): any game's end,
 *   onStart(): a round began, onPlayed(): a round has been on screen PLAYED_SECONDS (it counts as a game);
 *     it may answer a note ({ id, title, html }: a material the buddy found), shown when the round ends,
 *   onNoteMissed(note): the screen closed before that note was shown,
 *   gamesLeft(), leftText(n): the day's games left (see showLeft),
 *   onCatch(fish): fishing only, the kid landed a fish (see Fishing);
 *   onFind(find), onRun(run), dry, season: the sled's treasure hill only (see Sledding);
 *   season, onTrick(card), book: trick jumps only, see Bike;
 *   onDigFind(find), onRound(round), bones, treasures, maps, dry: the dino dig only (see Dig);
 *   chase: the sled and ski games' map chaser, true always / false never (tests; see chasers.js) }
 * Returns a function that closes the screen.
 */
export function openPlay(opts) {
  if (open) open();
  const root = document.createElement('div');
  root.className = 'playground';
  root.setAttribute('role', 'dialog');
  root.dataset.game = GAME_NAMES[opts.kind]; // for this device's record of restarts (diary.js)
  root.setAttribute('aria-label', `${GAME_NAMES[opts.kind]} with ${opts.visitor.name}`);
  root.innerHTML = `
    <div class="play-stage"><canvas class="play-field"></canvas><canvas class="play-hud"></canvas></div>
    <div class="play-top"><b>${GAME_NAMES[opts.kind]} with ${opts.visitor.name.replace(/[&<>"']/g, '')}<small class="play-left"></small></b><button class="btn play-close" aria-label="Done playing">Done</button></div>`;
  document.body.appendChild(root);
  const stage = root.querySelector('.play-stage');
  const field = root.querySelector('.play-field');
  const hud = root.querySelector('.play-hud');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const Game = opts.kind === 'hockey' ? Hockey : opts.kind === 'fishing' ? Fishing : opts.kind === 'football' ? Football : opts.kind === 'sledding' ? Sledding : opts.kind === 'race' ? SkiRace : opts.kind === 'train' ? PhotoTrain : opts.kind === 'tricks' ? Bike : opts.kind === 'dig' ? Dig : Play;
  // a game can ask for its own canvas (the ski race: { CW, CH } canvas pixels shown at cssW x cssH,
  // W x H game pixels, S device pixels per game pixel for its HUD); the others get layout()'s.
  // Its pixels are whole device pixels, so it is sized by the screen's real scale, not the capped one.
  const real = window.devicePixelRatio || 1;
  const own = Game.canvasFor?.(window.innerWidth, window.innerHeight, real);
  const { S, W, H } = own || layout(window.innerWidth, window.innerHeight);
  const cssW = own ? own.cssW : W * S; const cssH = own ? own.cssH : H * S;
  const hudS = own ? (own.S * dpr) / real : S * dpr;
  field.width = own ? own.CW : W; field.height = own ? own.CH : H;
  hud.width = Math.round(cssW * dpr); hud.height = Math.round(cssH * dpr);
  if (own) {
    // The stage is the whole screen, and the canvas covers it from the top left corner. Its size in
    // CSS pixels can have a fraction (a fine pixel is a whole number of DEVICE pixels), and a browser
    // may round a box to whole CSS pixels and so show the pixels uneven: the canvases keep a box of
    // whole pixels and a transform grows or shrinks them to the exact size.
    Object.assign(stage.style, { width: '100%', height: '100%', placeSelf: 'stretch', overflow: 'hidden' });
    Object.assign(field.style, { width: `${own.CW}px`, height: `${own.CH}px`, right: 'auto', bottom: 'auto', transformOrigin: '0 0', transform: `scale(${own.q / real})` });
    Object.assign(hud.style, { width: `${hud.width}px`, height: `${hud.height}px`, right: 'auto', bottom: 'auto', transformOrigin: '0 0', transform: `scale(${cssW / hud.width}, ${cssH / hud.height})` });
  } else {
    for (const c of [field, hud]) { c.style.width = `${cssW}px`; c.style.height = `${cssH}px`; }
    stage.style.width = `${cssW}px`; stage.style.height = `${cssH}px`;
  }
  // The tablet turned (or the window changed) in the middle of a game: the canvases keep the size
  // the game was laid out for, and the whole stage shrinks to fit, in the middle, so no button ends
  // up off the screen. Back at the first size it is as it was, pixel for pixel. (at() reads the
  // field's place on the screen, so taps still land where they look.)
  const opened = { w: window.innerWidth, h: window.innerHeight, css: stage.style.cssText };
  const onResize = () => {
    const w = window.innerWidth; const h = window.innerHeight;
    stage.style.cssText = opened.css;
    if (w === opened.w && h === opened.h) return;
    const k = Math.min(1, w / cssW, h / cssH);
    Object.assign(stage.style, {
      position: 'absolute', left: '0', top: '0', width: `${cssW}px`, height: `${cssH}px`,
      transformOrigin: '0 0', transform: `translate(${(w - cssW * k) / 2}px, ${(h - cssH * k) / 2}px) scale(${k})`,
    });
  };
  window.addEventListener('resize', onResize);
  // fishing: the lake for the kid's map, and today's bait odds
  const game = new Game({ W, H, kind: opts.kind, kid: opts.kid, visitor: opts.visitor, best: opts.best, map: opts.map, day: opts.day, seed: Date.now() % 100000, onCatch: opts.onCatch, onFind: opts.kind === 'dig' ? opts.onDigFind : opts.onFind, onRun: opts.onRun, onBook: opts.onBook, snow: opts.snow, dry: opts.dry, season: opts.season, weather: opts.weather, clues: opts.clues, found: opts.found, requests: opts.requests, night: opts.night, onPhoto: opts.onPhoto, onClue: opts.onClue, zoomer: opts.zoomer, onTrick: opts.onTrick, book: opts.book, newBike: opts.newBike, onRound: opts.onRound, bones: opts.bones, treasures: opts.treasures, maps: opts.maps, fanDry: opts.fanDry, onFan: opts.onFan, onFanSeen: opts.onFanSeen, chase: opts.chase });
  root.game = game; // for tests
  // for tests: the round's seconds and whether it counted; and time in the round passing at once
  root.played = () => round && { ...round };
  root.addPlayed = (secs) => countRound(secs);
  root.dataset.phase = game.phase; // set before the first frame too, so a test can read it right away
  // above and below the field on a tall screen: the map's own edge color
  root.style.background = fieldLook(opts.map).edge;
  // fishing draws its lake and fish with finer pixels, and a better rod shows more of the
  // lake (fieldW x fieldH lake pixels, shrunk to fit the same screen)
  if (game.Z) { field.width = (game.fieldW || W) * game.Z; field.height = (game.fieldH || H) * game.Z; }
  // the daily limit: opts.gamesLeft() says how many games are left today
  const left = () => (opts.gamesLeft ? opts.gamesLeft() : Infinity);
  const $left = root.querySelector('.play-left');
  const showLeft = () => {
    const n = left();
    game.locked = n <= 0;
    // opts.leftText(n): its own words (a borrowed ball runs out before the day's games do)
    if ($left) $left.textContent = opts.leftText?.(n) ?? (Number.isFinite(n) ? `${n} ${n === 1 ? 'game' : 'games'} left today` : '');
    // how far the title bar comes down over the field, in game pixels (0: the field starts below it)
    game.barH = Math.max(0, root.querySelector('.play-top').getBoundingClientRect().bottom - stage.getBoundingClientRect().top) / (cssW / W);
  };
  showLeft();
  const fctx = field.getContext('2d');
  const hctx = hud.getContext('2d');
  const snd = opts.sounds || {};

  // sounds and scores follow what the game did
  let seen = { count: 0, pops: 0, phase: game.phase, it: null };
  const listen = () => {
    if (game.kind === 'soccer' && game.count > seen.count) snd.kick?.(game.count);
    const pops = game.pops.length ? game.pops[game.pops.length - 1].at : 0;
    if (pops !== seen.pops && game.kind === 'tag' && game.it !== seen.it && game.it) snd.tag?.();
    if (game.phase === 'play' && seen.phase !== 'play') { opts.onStart?.(); if (!round || round.counted) round = { secs: 0, counted: false }; }
    if (game.sound) { snd[game.sound]?.(); game.sound = null; }
    if (game.phase === 'play' && seen.phase !== 'play') hideNote();
    if (game.phase === 'over' && seen.phase !== 'over') {
      if (note) showNote();
      snd.over?.(game.newBest);
      if (game.newBest) opts.onScore?.(game.score);
      opts.onOver?.(game.score);
      navigator.vibrate?.(game.newBest ? [30, 60, 30] : 60);
    }
    // for tests: what the game is doing
    root.dataset.phase = game.phase;
    root.dataset.score = game.kind === 'soccer' ? game.count : game.kind === 'hockey' ? game.goals.kid : game.kind === 'fishing' || game.kind === 'football' || game.kind === 'sledding' || game.kind === 'race' || game.kind === 'train' || game.kind === 'tricks' || game.kind === 'dig' ? game.score : game.free.toFixed(1);
    if (game.buzz) { navigator.vibrate?.(game.buzz); game.buzz = null; }
    const n = game.kind === 'soccer' && game.next();
    root.dataset.next = n ? String(Math.round((n.at - game.t) * 1000)) : '';
    // whose turn it is in keepy-uppy, and where they are across the field (0-1)
    root.dataset.want = game.want ? (game.want === game.kid ? 'kid' : 'vis') : '';
    root.dataset.wantx = game.want ? (game.want.x / game.W).toFixed(3) : '';
    seen = { count: game.kind === 'soccer' ? game.count : 0, pops, phase: game.phase, it: game.it };
  };

  const at = (e) => {
    const r = field.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };
  // one finger can hold the hockey button while another steers
  let down = null; let button = null;
  // Android sends pointercancel when it decides a still-held finger might be a scroll, a
  // long-press or a palm, even with touch-action: none. That is not a lift: the finger is
  // still on the glass (Taylor, 2026-11-21: "I was continuing to hold in many cases where it
  // thought I had let go"). So a cancelled touch stays held, keeps steering from touchmove,
  // and lets go only when a real touchend/touchcancel leaves no finger on the screen.
  let lost = null; // { down, button, x, y } held touches whose pointer events were cancelled
  let lastXY = null;
  const onDown = (e) => {
    if (e.target.closest('.play-close')) return;
    e.preventDefault();
    try { root.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
    const p = at(e);
    lastXY = [e.clientX, e.clientY];
    // games that take every finger (trick jumps: one thumb each side)
    if (game.multi) { fingers.set(e.pointerId, e.clientX); game.down(e.pointerId, ...p); listen(); return; }
    if (!game.holdAnywhere && game.press && game.onButton?.(...p) && game.phase === 'play') { lost = lost?.down ? { down: true } : null; button = e.pointerId; game.press(); listen(); return; }
    // (this finger takes over the steering only: a cancelled one still holding the button lets go when it lifts)
    lost = lost?.button ? { button: true } : null;
    down = e.pointerId;
    game.tap(...p);
    listen();
  };
  // (a game that steers by the finger's own move gets it in CSS pixels too: slide)
  const onMove = (e) => { if (down === e.pointerId) { const dx = e.clientX - (lastXY ? lastXY[0] : e.clientX); const dy = e.clientY - (lastXY ? lastXY[1] : e.clientY); lastXY = [e.clientX, e.clientY]; game.drag(...at(e)); game.slide?.(dx, dy); } };
  const letGo = (isButton, isDown) => {
    if (isButton) { button = null; game.release(); listen(); }
    if (isDown) { down = null; game.up?.(); if (game.holdAnywhere) { game.release(); listen(); } }
  };
  // trick jumps: every finger; a cancelled touch stays held until a finger on its side lifts
  const fingers = new Map(); // pointer id -> clientX where it went down
  const lostFingers = new Set();
  const liftFinger = (id) => { fingers.delete(id); lostFingers.delete(id); game.up(id); listen(); };
  const onUp = (e) => {
    if (game.multi) { if (fingers.has(e.pointerId)) liftFinger(e.pointerId); return; }
    letGo(button === e.pointerId, down === e.pointerId);
  };
  const onCancel = (e) => {
    if (game.multi) {
      if (!fingers.has(e.pointerId)) return;
      if (e.pointerType !== 'touch') liftFinger(e.pointerId); else lostFingers.add(e.pointerId);
      return;
    }
    const isButton = button === e.pointerId; const isDown = down === e.pointerId;
    if (!isButton && !isDown) return;
    if (e.pointerType !== 'touch') { letGo(isButton, isDown); return; }
    lost = { button: isButton || lost?.button, down: isDown || lost?.down };
  };
  const onTouchMove = (e) => {
    if (!lost?.down || !e.touches.length) return;
    // follow the finger nearest to where the steering finger last was
    let best = e.touches[0]; let bd = Infinity;
    for (const t of e.touches) {
      const d = lastXY ? (t.clientX - lastXY[0]) ** 2 + (t.clientY - lastXY[1]) ** 2 : 0;
      if (d < bd) { bd = d; best = t; }
    }
    const dx = lastXY ? best.clientX - lastXY[0] : 0;
    lastXY = [best.clientX, best.clientY];
    game.drag(...at(best));
    game.slide?.(dx);
  };
  const onTouchEnd = (e) => {
    if (game.multi && lostFingers.size) {
      if (!e.touches.length) { for (const id of [...lostFingers]) liftFinger(id); return; }
      // more fingers held than touch the screen (a live finger's pointerup came first): the
      // lifted ones were cancelled ones, the nearest to where a finger just lifted
      for (const t of e.changedTouches) {
        if (fingers.size <= e.touches.length) break;
        let best = null; let bd = Infinity;
        for (const id of lostFingers) { const d = Math.abs(fingers.get(id) - t.clientX); if (d < bd) { bd = d; best = id; } }
        if (best != null) liftFinger(best);
      }
      return;
    }
    if (!lost || e.touches.length) return;
    const l = lost; lost = null;
    letGo(l.button && button != null, l.down && down != null);
  };
  const noMenu = (e) => e.preventDefault();
  const onKey = (e) => { if (game.key && !e.repeat) { game.key(e.code, e.type === 'keydown'); listen(); } };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('contextmenu', noMenu);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd);
  window.addEventListener('touchcancel', onTouchEnd);

  // the round going now: seconds in it, and whether it has counted as a game yet
  let round = null;
  const countRound = (dt) => {
    if (!round || round.counted) return;
    round.secs += dt;
    if (round.secs < PLAYED_SECONDS) return;
    round.counted = true;
    const said = opts.onPlayed?.();
    if (said) { note = said; root.dataset.find = said.id || ''; if (game.phase === 'over') showNote(); }
    showLeft();
  };

  // A note from the game that counted (a material the buddy found, craftmats.js): it waits for the
  // round's end and stays a few seconds, under the top bar, clear of the game's own buttons
  let note = null; let noteShown = false; let noteTimer = 0;
  const $note = document.createElement('div');
  $note.className = 'play-note';
  $note.hidden = true;
  $note.setAttribute('role', 'status');
  root.appendChild($note);
  function showNote() {
    if (!note || noteShown) return;
    noteShown = true;
    $note.innerHTML = note.html;
    $note.hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(hideNote, 6000);
    setTimeout(() => snd.chime?.(), 450);
  }
  function hideNote() {
    if (!noteShown) return;
    $note.hidden = true;
    clearTimeout(noteTimer);
    note = null; noteShown = false;
  }

  let last = performance.now();
  let raf = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    // (a frame counts at most 0.1 s; a game that says its frames are long for now (game.longFrames: the ski
    // race's 3-2-1 while it paints) up to 0.5 s, so that its clock keeps time)
    const dt = Math.min(game.longFrames ? 0.5 : 0.1, (now - last) / 1000);
    last = now;
    game.step(dt);
    listen();
    countRound(dt);
    game.draw(fctx);
    game.drawHud(hctx, hudS);
  };
  raf = requestAnimationFrame(frame);
  const onVis = () => { last = performance.now(); };
  document.addEventListener('visibilitychange', onVis);

  const close = () => {
    cancelAnimationFrame(raf);
    clearTimeout(noteTimer);
    if (note && !noteShown) opts.onNoteMissed?.(note);
    root.removeEventListener('pointerdown', onDown);
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('contextmenu', noMenu);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('resize', onResize);
    root.remove();
    open = null;
    opts.onClose?.();
  };
  root.querySelector('.play-close').addEventListener('click', close);
  open = close;
  return close;
}

export const playing = () => Boolean(open);
