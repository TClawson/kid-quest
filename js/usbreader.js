// The USB token reader for the buddy station: a Raspberry Pi Pico 2 (USB vendor id 0x2E8A) with
// an RFID reader, plugged into the Raspberry Pi station (desktop Chromium, which has no Web NFC).
// Read with Web Serial (navigator.serial). Its program prints text lines, each ending in a newline:
//   TOKEN 04:4f:23:9b:e4:2a:81        once, when a token arrives
//     still here: 9 of 9 reads        about once a second while it rests there
//   GONE                              when it leaves
// and other lines now and then (a greeting, the reader's chip version), which are ignored.
// stationrules.js readTokenText turns those lines into readings, the same (serial, at) a phone's
// NFC reading gives: "still here" is another reading of the resting token, as a tag resting on a
// phone keeps being read, so the five-second rule (freshTap) keeps it from counting as a new tap.
// The game never writes to the port.
//
// The same shape as nfc.js, so station.js (through reader.js) treats the two alike: one listener
// at a time (start() with a new listener hands the running reading over), a state with
// { supported, scanning, starting, perm, error }, watchers told of every change, and nothing asked
// of the browser without a parent's tap: start() may bring up Chromium's device picker
// (requestPort) when no reader was allowed yet, so it must come from a tap; startIfAllowed()
// never does. perm is 'granted' when navigator.serial.getPorts() already gives the reader (the
// browser remembers the parent's choice), else 'prompt'.
//
// Staying alive: when the reader goes away (unplugged, the Pi asleep and woken, the stream ending
// or failing), reading stops and the state says so; once a reading was wanted (start, and no
// stop since), it starts again by itself, without the picker, when navigator.serial says a port
// was connected or the page shows again. Never on a timer.

import { readTokenText, tokenTextState } from './stationrules.js';

/** The Raspberry Pi Pico's USB vendor id. */
export const PICO_VENDOR = 0x2E8A;
const BAUD = 115200;
const FILTERS = [{ usbVendorId: PICO_VENDOR }];

const U = {
  port: null,       // the SerialPort being read (or last read)
  reader: null,     // its stream reader while reading
  loop: null,       // the read loop's promise (settles once the port is closed again)
  closing: null,    // a close still under way (a new start waits for it)
  scanning: false,
  starting: null,   // the start promise while it runs
  listener: null,   // (serial, at) => void
  want: false,      // a reading is wanted (start, no stop since): come back by itself
  gen: 0,           // counts stops: a start or a read loop from before a stop gives up
  perm: '',         // 'granted' | 'prompt' | '' (not looked up yet)
  error: '',
  watchers: new Set(),
};

const serial = () => (typeof navigator !== 'undefined' ? navigator.serial : undefined);

/** Can this browser talk to a USB reader at all (Web Serial)? */
export function usbSupported() {
  return typeof window !== 'undefined' && Boolean(serial());
}

/**
 * What the reader is doing: { supported, scanning, starting, perm, error, known }. known: a
 * reader was connected since the page opened (gone now when it isn't reading and has an error).
 */
export function usbState() {
  return { supported: usbSupported(), scanning: U.scanning, starting: Boolean(U.starting), perm: U.perm, error: U.error, known: Boolean(U.port) };
}

/** Be told when the reader's state changes. Returns a function that stops telling. */
export function onUsbChange(fn) {
  U.watchers.add(fn);
  return () => U.watchers.delete(fn);
}

function changed() {
  for (const fn of [...U.watchers]) {
    try { fn(); } catch { /* a watcher's own trouble */ }
  }
}

const isPico = (port) => {
  try { return port?.getInfo?.().usbVendorId === PICO_VENDOR; } catch { return false; }
};

/** The reader among the ports this site was already allowed (and that are plugged in), or null. */
async function grantedPort() {
  try {
    const ports = await serial().getPorts();
    return ports.find((p) => p === U.port && isPico(p)) || ports.find(isPico) || null;
  } catch {
    return null;
  }
}

/** Whether the reader is already allowed and plugged in ('granted'), else 'prompt'. Never asks. */
export async function usbPermission() {
  if (!usbSupported()) return '';
  const was = U.perm;
  U.perm = (await grantedPort()) ? 'granted' : 'prompt';
  if (U.perm !== was) changed();
  return U.perm;
}

/**
 * Start reading, sending each token's serial number to listener(serial, at). Already reading: the
 * listener takes over. With no reader allowed yet this brings up the browser's device picker, so
 * it must come from a parent's tap (ask false: never the picker). Resolves to whether it is reading;
 * a failure is in usbState().error.
 */
export async function startUsb(listener, { ask = true } = {}) {
  U.listener = listener;
  U.want = true;
  if (U.scanning) return true;
  if (U.starting) return U.starting;
  if (!usbSupported()) return false;
  const gen = U.gen;
  const run = (async () => {
    await null; // run below only once U.starting is set
    let port = null;
    try {
      await U.loop; // a reading that is ending closes its port first
      await U.closing;
      port = await grantedPort();
      if (!port && ask) port = await serial().requestPort({ filters: FILTERS });
      if (gen !== U.gen) return false; // stopped while it was starting
      if (!port) {
        U.perm = 'prompt';
        U.error = U.port ? usbError({ name: 'NotFoundError' }) : '';
        return false;
      }
      U.port = port;
      U.perm = 'granted';
      try {
        await port.open({ baudRate: BAUD });
      } catch (e) {
        // unplugged a moment ago, or another program has it open
        if (gen === U.gen) U.error = 'Couldn\'t open the reader. Plug it in again, and close any other program that uses it.';
        return false;
      }
      try { await port.setSignals({ dataTerminalReady: true }); } catch { /* some boards need it, the Pico reads without it */ }
      if (gen !== U.gen) { U.closing = closePort(port); return false; }
      U.scanning = true;
      U.error = '';
      U.loop = readLoop(port, gen);
      return true;
    } catch (e) {
      if (gen !== U.gen) return false;
      U.error = usbError(e);
      return false;
    } finally {
      if (U.starting === run) U.starting = null;
      changed();
    }
  })();
  U.starting = run;
  changed();
  return run;
}

/** Start reading only if the reader is already allowed and plugged in (never the picker). */
export async function startUsbIfAllowed(listener) {
  U.listener = listener;
  U.want = true;
  if (U.scanning) return true;
  const perm = await usbPermission();
  return perm === 'granted' ? startUsb(U.listener, { ask: false }) : false;
}

/** Stop reading (and forget the listener): the port is closed and nothing comes back by itself. */
export function stopUsb() {
  const was = U.scanning || Boolean(U.starting);
  U.gen += 1;
  U.want = false;
  U.listener = null;
  U.scanning = false;
  U.starting = null;
  const { reader, port } = U;
  U.reader = null;
  if (reader) reader.cancel().catch(() => {}); // the read loop then closes the port
  else if (port) U.closing = closePort(port);
  if (was) changed();
}

/** Reads text from the port, line by line, until it ends, fails or reading stops. */
async function readLoop(port, gen) {
  const lines = tokenTextState();
  const decoder = new TextDecoder();
  let stream = port.readable;
  let err = null;
  while (stream && gen === U.gen) {
    let reader;
    try { reader = stream.getReader(); } catch (e) { err = e; break; }
    U.reader = reader;
    let ended = false;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) { ended = true; break; }
        if (gen !== U.gen) break;
        for (const s of readTokenText(lines, decoder.decode(value, { stream: true }))) {
          try { U.listener?.(s, Date.now()); } catch { /* the listener's own trouble */ }
        }
      }
    } catch (e) {
      err = e; // a lost device fails the stream; a passing fault (a framing error) gives a new one
    } finally {
      try { reader.releaseLock(); } catch { /* already let go */ }
      if (U.reader === reader) U.reader = null;
    }
    if (ended || gen !== U.gen) break;
    const next = port.readable;
    if (!next || next === stream) break;
    stream = next;
    err = null;
  }
  await closePort(port);
  if (gen !== U.gen) return; // stopped on purpose
  // the reader went away by itself: say so; a 'connect' or the page showing again brings it back
  U.scanning = false;
  U.error = usbError(err || { name: 'NetworkError' });
  changed();
}

async function closePort(port) {
  try { await port.close(); } catch { /* already closed, or gone */ }
}

/** Come back by itself: a reading is wanted, the reader isn't reading, and it is allowed (no picker). */
function comeBack() {
  if (!usbSupported()) return;
  if (!U.want || U.scanning || U.starting) { usbPermission(); return; }
  startUsbIfAllowed(U.listener);
}

/** A failed or lost reading, in words a parent can act on. */
export function usbError(e) {
  if (e?.name === 'NotFoundError') return 'Reader not found: plug it into a USB port.';
  if (e?.name === 'NetworkError' || e?.name === 'BreakError' || e?.name === 'BufferOverrunError' || e?.name === 'FramingError' || e?.name === 'ParityError') return 'Reader not found: plug it into a USB port.';
  if (e?.name === 'SecurityError' || e?.name === 'NotAllowedError') return 'The browser didn\'t let the game use the reader. Tap Connect the token reader and pick it.';
  return `Couldn't start the reader: ${e?.message || e}`;
}

const nav = serial();
if (typeof window !== 'undefined' && nav?.addEventListener) {
  nav.addEventListener('connect', () => comeBack());
  nav.addEventListener('disconnect', (e) => {
    const port = e.target && e.target !== nav ? e.target : null;
    // the reader we read: end its reading now (the stream also ends by itself)
    if (port && port === U.port && U.reader) U.reader.cancel().catch(() => {});
    else usbPermission();
  });
  globalThis.document?.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') comeBack();
  });
}
