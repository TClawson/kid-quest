// The words of an element with each pixel icon (js/iconart.js) written as its name in braces, so a
// test can read "{coin} 40" where the screen shows the coin icon beside 40.
//
//   iconText(page, selector[, opts])  like page.textContent: waits for the selector, reads the first match
//   iconText(locator[, opts])         like locator.textContent: strict, it fails if more than one matches
//   iconTextAll(locator[, opts])      every match, in order, like locator.allTextContents
//
// opts.shown reads innerText instead of textContent, as locator.innerText does: only what is rendered
// counts, so an icon that is not displayed (display: none, or inside something hidden) is left out.
//
// It fails, naming the icon, when an icon it reads has no drawing (no <rect> in its svg) or, when the
// icon is displayed, has no size: a name in braces must stand for a picture on the screen.

function read(el, shown) {
  const icons = [...el.querySelectorAll('[data-icon]')];
  if (el.matches('[data-icon]')) icons.unshift(el);
  const displayed = (ic) => ic.getClientRects().length > 0;
  for (const ic of icons) {
    const name = ic.dataset.icon;
    if (!ic.querySelector('svg rect')) throw new Error(`icon {${name}} has no drawing (no svg rect)`);
    if (displayed(ic)) {
      // the drawing must have a size (the icon's own box may be 0 high: in a line of set height it
      // takes no height, by design, and its drawing overhangs it)
      const box = ic.getBoundingClientRect();
      const svg = ic.querySelector('svg').getBoundingClientRect();
      if (!(box.width > 0 && svg.width > 0 && svg.height > 0)) {
        throw new Error(`icon {${name}} is displayed with no size (${box.width}x${box.height}, svg ${svg.width}x${svg.height})`);
      }
    }
  }
  if (!shown) {
    if (el.matches('[data-icon]')) return `{${el.dataset.icon}}`;
    const copy = el.cloneNode(true);
    for (const ic of copy.querySelectorAll('[data-icon]')) ic.replaceWith(`{${ic.dataset.icon}}`);
    return copy.textContent;
  }
  // innerText needs the live layout: swap each displayed icon for a text node with its name, as the
  // emoji was a letter in the line (the icon's drawing is a block, which innerText would set on a line
  // of its own), read, and put the icons back (all in one synchronous step: the page never paints it)
  if (el.matches('[data-icon]')) return displayed(el) ? `{${el.dataset.icon}}` : '';
  const swapped = [];
  try {
    for (const ic of icons) {
      if (!displayed(ic) || getComputedStyle(ic).visibility !== 'visible') continue;
      const t = document.createTextNode(`{${ic.dataset.icon}}`);
      ic.replaceWith(t);
      swapped.push([t, ic]);
    }
    return el.innerText;
  } finally {
    for (const [t, ic] of swapped) t.replaceWith(ic);
  }
}

function target(args) {
  if (typeof args[1] === 'string') return { locator: args[0].locator(args[1]).first(), opts: args[2] || {} };
  if (!args[0] || typeof args[0].first !== 'function') throw new TypeError('iconText takes (page, selector) or a Locator');
  return { locator: args[0], opts: args[1] || {} };
}

export function iconText(...args) {
  const { locator, opts } = target(args);
  return locator.evaluate(read, Boolean(opts.shown));
}

export async function iconTextAll(locator, opts = {}) {
  if (!locator || typeof locator.first !== 'function') throw new TypeError('iconTextAll takes a Locator');
  const n = await locator.count();
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(await locator.nth(i).evaluate(read, Boolean(opts.shown)));
  return out;
}
