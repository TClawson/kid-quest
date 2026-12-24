// One copy of the game at a time on a device. app.js imports this module, and because of the
// await at the end of it, nothing in app.js runs until this copy is the one that may play.
//
// Two copies open at once (two windows on the buddy station after a power cut, or a browser tab
// beside the installed app) share one saved game: each keeps saving and redrawing over the other.
// So the copy that is open first plays, and a later one stays idle: app.js never starts in it, so
// it draws, saves and syncs nothing, and it shows a "Play here" button.
//
// - The playing copy holds a Web Lock for as long as its page lives. The browser lets go of it
//   when the page closes, reloads or crashes, so nothing can be left locked. An idle copy waits
//   in line for it, and starts by itself when the playing copy goes away.
// - A copy nobody is looking at gives way: when a copy on screen asks, a hidden one that isn't in
//   the middle of something (onlyCopy.busy, set by app.js) hands over. So opening the app while an
//   old tab sits in the background just works, and so does going back to that tab.
// - "Play here" takes the game over from wherever it is; the other copy goes idle.
// A browser without Web Locks plays as before.

window.kqLoaded = true; // every file of the app has come (index.html waits for this)

const NAME = 'kidquest.playing';
const PATIENCE = 1500; // say "already open" after this long even if the other copy doesn't answer

/**
 * app.js sets busy(): whether giving way now would lose what the kid is doing, and leaving(): called
 * just before this copy gives way.
 */
export const onlyCopy = { busy: () => false, leaving: () => {} };

const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel(NAME) : null;
const onScreen = () => document.visibilityState === 'visible';

let start;
const myTurn = new Promise((resolve) => { start = resolve; });

let playing = false;
let leaving = false;
let line = null; // this copy's place in the line for the lock (an AbortController), while it waits
let patience = 0;

function play() {
  playing = true;
  line = null;
  clearTimeout(patience);
  document.querySelector('.other-copy')?.remove();
  start();
}

/** Stop playing here: a reload drops the lock, and this page comes back idle. */
function giveWay() {
  if (leaving) return;
  leaving = true;
  onlyCopy.leaving();
  window.location.reload();
}

function request(options) {
  navigator.locks.request(NAME, options, () => {
    play();
    return new Promise(() => {}); // held until the page goes away
  }).catch((err) => {
    if (playing) giveWay(); // another copy took over ("Play here")
    else if (err?.name !== 'AbortError') play(); // locks don't work here: play as before
  });
}

function waitInLine() {
  if (playing || line) return;
  line = new AbortController();
  request({ signal: line.signal });
  channel?.postMessage({ ask: true, onScreen: onScreen() });
  clearTimeout(patience);
  patience = setTimeout(showIdle, PATIENCE);
}

function leaveLine() {
  line?.abort();
  line = null;
  clearTimeout(patience);
}

function takeOver() {
  leaveLine();
  request({ steal: true });
}

function showIdle() {
  if (playing || document.querySelector('.other-copy')) return;
  const el = document.createElement('div');
  el.className = 'other-copy';
  el.innerHTML = `
    <img src="icons/icon-192.png" alt="" width="96" height="96">
    <h1>Kid Quest is already open</h1>
    <p>It’s open in another window on this device.</p>
    <button class="btn huge" type="button">Play here</button>`;
  el.querySelector('button').addEventListener('click', takeOver);
  document.body.appendChild(el);
}

if (!navigator.locks) play();
else {
  channel?.addEventListener('message', ({ data }) => {
    if (playing && data?.ask) {
      if (data.onScreen && !onScreen() && !onlyCopy.busy()) giveWay();
      else channel.postMessage({ here: true });
    } else if (!playing && data?.here) {
      showIdle();
      // an idle copy nobody sees stays out of the line, so it can't start behind the one on screen
      if (!onScreen()) leaveLine();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (playing) return;
    if (onScreen()) { leaveLine(); waitInLine(); } else if (document.querySelector('.other-copy')) leaveLine();
  });
  waitInLine();
}

await myTurn;
