// The buddy station's one token reader, whichever this device has (station.js reads through
// this): a phone's own NFC (nfc.js, Chrome on Android) where the browser has Web NFC, exactly as
// before; else the USB token reader (usbreader.js: a Raspberry Pi Pico with an RFID reader, read
// with Web Serial, on the Raspberry Pi station's Chromium); else none. Both give the same
// readings (serial, at), the same state and the same rule: nothing is asked of the browser (the
// NFC permission, the USB device picker) without a parent's tap.

import { nfcSupported, nfcState, nfcPermission, startNfc, startNfcIfAllowed, stopNfc, onNfcChange } from './nfc.js';
import { usbSupported, usbState, usbPermission, startUsb, startUsbIfAllowed, stopUsb, onUsbChange } from './usbreader.js';

/** Which reader this device has: 'nfc', 'usb' or '' (none). */
export function readerKind() {
  if (nfcSupported()) return 'nfc';
  if (usbSupported()) return 'usb';
  return '';
}

const usb = () => readerKind() === 'usb';

/** Can this device read chore tokens at all? */
export const readerSupported = () => readerKind() !== '';

/** What the reader is doing: { kind, supported, scanning, starting, perm, error, known (USB: a reader was connected since the page opened) }. */
export function readerState() {
  return { kind: readerKind(), known: false, ...(usb() ? usbState() : nfcState()) };
}

/** Looks up (never asks for) the reader's permission: 'granted', 'prompt', 'denied' or ''. */
export const readerPermission = () => (usb() ? usbPermission() : nfcPermission());

/**
 * Start reading for listener(serial, at); from a parent's tap, as it may ask the browser (ask
 * false: the USB reader never brings up the device picker; NFC asks only when not yet allowed).
 */
export const startReader = (listener, { ask = true } = {}) => (usb() ? startUsb(listener, { ask }) : startNfc(listener));

/** Start reading only when already allowed (never asks). */
export const startReaderIfAllowed = (listener) => (usb() ? startUsbIfAllowed(listener) : startNfcIfAllowed(listener));

/** Stop reading. */
export const stopReader = () => (usb() ? stopUsb() : stopNfc());

/**
 * The page shows again: a phone may have dropped its NFC scan while hidden without saying so, so
 * that one starts afresh; the USB reader keeps reading (or, lost, comes back by itself), so its
 * reading is only handed to listener.
 */
export function freshReader(listener) {
  if (usb()) return startUsbIfAllowed(listener);
  stopNfc();
  return startNfc(listener);
}

/** Be told when the reader's state changes. Returns a function that stops telling. */
export const onReaderChange = (fn) => (usb() ? onUsbChange(fn) : onNfcChange(fn));
