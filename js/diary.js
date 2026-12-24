// This device's own record of restarts and errors, for when a kid says "it restarted" and nobody
// saw it. Parents > Settings shows it. It stays on the device (localStorage): the last ENTRIES
// things that went wrong, no names, and nothing about what the kids do beyond the screen showing.
//
// A page that is about to go says goodbye (pagehide), and one that is put away is hidden first.
// So a page that was on screen a moment ago and never said goodbye was stopped from outside: the
// tablet ran out of memory, the browser crashed or the power went. The page writes down where it
// is every few seconds, and the next start reads it.

const KEY = 'kidquest.diary';
const HERE = 'kidquest.here';
const ENTRIES = 40;
const BEAT = 5000;

const read = (key, none) => { try { return JSON.parse(localStorage.getItem(key)) ?? none; } catch { return none; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full: it just isn't written down */ } };

/**
 * What the last page's end was, from what it wrote down ({ at, on: on screen, bye, why, view, over })
 * and how this one started (nav: the browser's word for it, discarded: Chrome dropped the page).
 * An entry's { kind, view, over }, or null when it was put away or closed as usual.
 */
export function lastEnd(here, { nav = 'navigate', discarded = false } = {}) {
  if (!here) return null;
  const at = { at: here.at, view: here.view, over: here.over };
  if (here.why) return here.over ? { kind: here.why, ...at } : null; // the game's own restart: only news if it cut something off
  if (discarded) return { kind: 'dropped', ...at };
  if (here.on && !here.bye) return { kind: 'stopped', ...at };
  if (here.on && nav === 'reload') return { kind: 'reloaded', ...at };
  if (here.bye && here.over) return { kind: 'closed', ...at }; // closed right out of a game
  return null;
}

let where = () => ({});
let entries = null;
let leaving = '';

function add(e) {
  entries = [...(entries || read(KEY, [])), { at: Date.now(), ...e }].slice(-ENTRIES);
  write(KEY, entries);
}

/** The game is about to restart itself: 'version' (a new one) or 'other' (another copy plays on). */
export function saysWhy(why) { leaving = why; }

const said = new Map(); // an error that comes back every frame is written down once, with a count
function error(message, stack, version) {
  const at = String(stack || '').split('\n').find((l) => /\/js\/|index\.html/.test(l))?.trim().replace(/https?:\/\/[^/]+\S*?\/(js\/|index)/, '$1').slice(0, 120) || '';
  const what = String(message || 'unknown').slice(0, 200);
  const id = `${what}|${at}`;
  const n = (said.get(id) || 0) + 1;
  said.set(id, n);
  if (n === 1) { if (said.size <= 12) add({ kind: 'error', what, from: at, version, ...where() }); return; }
  if (!Number.isInteger(Math.log10(n))) return;
  const e = (entries || []).findLast((x) => x.kind === 'error' && x.what === what && x.from === at);
  if (e) { e.n = n; write(KEY, entries); }
}

/** where(): { view, over } (the screen, and the game or pop-up over it). */
export function startDiary(whereNow, version = '') {
  where = whereNow;
  const end = lastEnd(read(HERE, null), { nav: performance.getEntriesByType?.('navigation')[0]?.type, discarded: Boolean(document.wasDiscarded) });
  if (end) add({ ...end, back: Date.now() });
  const here = (more) => write(HERE, { at: Date.now(), on: document.visibilityState === 'visible', ...where(), ...more });
  here();
  setInterval(here, BEAT);
  document.addEventListener('visibilitychange', () => here(leaving ? { why: leaving } : {}));
  window.addEventListener('pagehide', () => here({ bye: true, ...(leaving ? { why: leaving } : {}) }));
  window.addEventListener('error', (e) => { if (e.message) error(e.message, e.error?.stack || `${e.filename}:${e.lineno}`, version); });
  window.addEventListener('unhandledrejection', (e) => error(e.reason?.message || e.reason, e.reason?.stack, version));
}

const SCREENS = { home: 'the kid picker', kid: 'the village', timer: 'the piano timer', watch: 'the piano listener', parent: 'the parents’ screens', wardrobe: 'the shop', battle: 'the battle screen', preserve: 'Oak Hollow', lens: 'the camera', rack: 'the coloring pages', bench: 'the workshop bench', guides: 'a guide', studio: 'the studio', lab: 'the Note-o-Matic', compose: 'the composing desk', songbook: 'the songbook', station: 'the buddy station' };
const KINDS = {
  stopped: 'The page was stopped while it was on screen (out of memory, a browser crash or a power cut)',
  dropped: 'The tablet dropped the page to save memory',
  reloaded: 'The page was reloaded by the browser or by hand',
  closed: 'The app was closed in the middle of a game',
  version: 'The game restarted into a new version',
  other: 'Another window took the game over',
  boot: 'The game could not start',
  error: 'Error',
};

/** The entries as lines, newest first: { when: Date, text, small }. */
export function diaryLines(list = entries || read(KEY, [])) {
  return [...list].reverse().map((e) => ({
    when: new Date(e.at),
    text: `${KINDS[e.kind] || e.kind}${e.kind === 'error' ? `: ${e.what}` : ''}${e.n ? ` (${e.n} times)` : ''}`,
    small: [e.over ? `in ${e.over}` : e.view ? `on ${SCREENS[e.view] || e.view}` : '', e.from || '', e.version ? `version ${e.version}` : ''].filter(Boolean).join(' · '),
  }));
}

export function clearDiary() { entries = []; write(KEY, entries); }
