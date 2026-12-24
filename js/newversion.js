// When a new version of the game may take over from the page that is open.
//
// Every publish reaches an open page by itself: it looks for a new version when it opens, each
// time it comes to the front and every half hour. The new version downloads while the page plays
// on (sw.js), and a reload then shows it. That reload is a restart: whatever is on screen is gone.
// Until 2026-12-24 it came at once, unless one of six listed screens was showing. The games
// weren't on that list, so a publish could restart a kid in the middle of a round.
//
// Now it is the other way round. A new version waits until nobody would notice:
// - the page has only just been opened (or come back to) and nobody has touched it yet;
// - it has been in the background for a while;
// - or nobody has touched it for a while.
// And never while a game, a pop-up or anything else covers the screen (covering(): it looks at the
// page itself, so a new game is safe without being listed here), while someone is typing, or on
// the screens in NEVER, which are used without touching. A parent can also let it in from
// Parents > Settings (now()). Closing the app and opening it again always shows it.

/** Screens that are busy without touches: they are left alone until the kid leaves them. */
export const NEVER = new Set(['timer', 'watch', 'listen', 'studio', 'lab', 'compose', 'songbook', 'guides', 'battle', 'lens', 'station', 'nfc', 'craft', 'setup']);
/** Where a restart loses nothing: the kid picker, and the village outdoors. */
const RESTING = new Set(['home', 'kid']);

/** How long, in ms: away (in the background) or quiet (no touch) before a restart. Tests shorten them. */
export const WAITS = {
  resting: { away: 60_000, quiet: 3 * 60_000 },
  elsewhere: { away: 10 * 60_000, quiet: 10 * 60_000 }, // the parents' screens, the shop, inside a building
  look: 30 * 60_000,
  again: 2 * 60_000,
  check: 5000,
};

/**
 * Whether now is a good moment.
 *   view, indoors: the screen, and for a kid's screen whether the buddy is inside a building
 *   covered: a game, pop-up or anything else is over the screen; typing: a field is being typed in
 *   untouched: nobody has touched the page since it was opened or come back to
 *   away: ms in the background (0 on screen); quiet: ms since the last touch
 */
export function goodMoment({ view, indoors = false, covered = false, typing = false, untouched = false, away = 0, quiet = 0 }) {
  if (NEVER.has(view) || covered || typing) return false;
  const resting = RESTING.has(view) && !indoors;
  if (resting && untouched) return true;
  const w = resting ? WAITS.resting : WAITS.elsewhere;
  return away >= w.away || quiet >= w.quiet;
}

/** What big thing is over the app, if any: a game, an open pop-up, a photo, a print page (not a toast, nor the sleeping screen). */
export function covering(doc = document) {
  const { innerWidth: w, innerHeight: h } = doc.defaultView;
  return [...doc.body.children].findLast((el) => {
    if (el.id === 'app' || el.matches('script, noscript, .toast, .float-xp, .idle-veil')) return false;
    const r = el.getBoundingClientRect();
    return r.width * r.height >= (w * h) / 5;
  });
}
const covered = () => Boolean(covering());

/** When and from what this page's version was published ({ at: Date, commit }), or null for one that wasn't. */
export async function thisVersion() {
  // (while a new one waits there are two; the older name is the one in use)
  const names = await globalThis.caches?.keys().catch(() => []) || [];
  const m = names.map((n) => n.match(/^kidquest-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)-(\w+)$/)).filter(Boolean).sort((x, y) => (x[0] < y[0] ? -1 : 1))[0];
  return m && { at: new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5])), commit: m[6].slice(0, 7) };
}

/**
 * Keeps the page up to date. now(): { view, indoors } of the screen showing; leaving(): called just
 * before the page restarts into a new version.
 * Returns { busy(): whether a restart now would cost the kid something (for onecopy.js),
 *   ready(): a new version has downloaded and waits, letIn(): restart into it now,
 *   look(): look for one, answers 'ready', 'none' or 'offline' once it is known }.
 */
export function keepFresh(now, leaving = () => {}) {
  const time = () => Date.now(); // (performance.now() may stand still while a tablet sleeps)
  const hidden = () => document.visibilityState === 'hidden';
  let touched = time();
  let untouched = true;
  let hiddenAt = hidden() ? time() : 0;
  let reg = null;
  let taken = false; // the new version already serves this page: only the reload is left
  let forced = false;
  let reloading = false;

  const sw = 'serviceWorker' in navigator && window.location.protocol !== 'file:' ? navigator.serviceWorker : null;
  const ready = () => taken || Boolean(reg?.waiting && sw.controller);
  const typing = () => Boolean(document.activeElement?.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, select'));
  const good = () => {
    const t = time();
    return goodMoment({ ...now(), covered: covered(), typing: typing(), untouched, away: hiddenAt ? t - hiddenAt : 0, quiet: t - touched });
  };
  const check = () => {
    if (reloading || !ready() || !(forced || good())) return;
    if (!taken) { reg.waiting.postMessage('take over'); return; } // its controllerchange comes back here
    reloading = true;
    leaving();
    window.location.reload();
  };
  const touch = () => { touched = time(); untouched = false; };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(type, touch, { capture: true, passive: true });

  /** Once the version being fetched (if any) is here, or couldn't come. */
  const settled = (w) => new Promise((done) => {
    if (!w || w.state !== 'installing') { done(); return; }
    w.addEventListener('statechange', () => { if (w.state !== 'installing') done(); });
  });
  const look = async () => {
    if (!reg) return 'none';
    try { await reg.update(); } catch { return ready() ? 'ready' : 'offline'; }
    const coming = reg.installing;
    await settled(coming);
    return ready() ? 'ready' : coming?.state === 'redundant' ? 'offline' : 'none';
  };

  if (sw) {
    // (the very first visit has no worker yet: the one that then takes over is this same version)
    let served = Boolean(sw.controller);
    sw.addEventListener('controllerchange', () => {
      if (!served) { served = true; return; }
      taken = true;
      check();
    });
    sw.register('sw.js', { updateViaCache: 'none' }).then((r) => {
      reg = r;
      const arrives = async () => {
        const coming = reg.installing;
        await settled(coming);
        // it didn't come whole (the network dropped, or the site is just being updated): look again soon
        if (coming?.state === 'redundant' && !ready()) setTimeout(look, WAITS.again); else check();
      };
      reg.addEventListener('updatefound', arrives);
      arrives();
      look();
      document.addEventListener('visibilitychange', () => { if (!hidden()) look(); });
      setInterval(look, WAITS.look);
    }).catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (hidden()) { hiddenAt = time(); return; }
      check(); // back after a long time away: now, before anything is started
      // back after a little while: as if just opened
      if (hiddenAt && time() - hiddenAt >= WAITS.resting.away) untouched = true;
      hiddenAt = 0;
    });
    const tick = () => { check(); setTimeout(tick, WAITS.check); };
    setTimeout(tick, WAITS.check);
  }
  return { busy: () => NEVER.has(now().view) || covered(), ready, letIn: () => { forced = true; check(); }, look };
}
