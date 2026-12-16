// Settings › Test tools › Craft House camera test (behind the parent PIN): a page for trying the
// Craft House's printed coloring pages and the page scanner on the family's own tablet, paper
// and crayons, before kids ever see it. It prints the fox page and the color test page in an
// in-app print view, opens the tablet's back camera full screen (craftcam.js, the view the kids'
// come-alive camera uses too), which lights up the five black squares as it finds them and
// grabs a few frames by itself once the page holds still (or takes one photo from the camera
// app or the gallery), then shows what the scan made: the kid's real coloring (look A) and one
// color a part (look B) side by side, the animal alive on grass the way it is everywhere
// (craftshow.js playStrip), the name and snack boxes, and every number, with a button that
// copies a report to paste into a chat. The color test page shows the color read from each box
// instead.
//
// Nothing here reads or writes the kids' or the family's data: no app state, no family sync,
// no storage. The camera stops when its view closes; no frame or photo is kept.
//
// app.js draws the screen with an empty #craft-test; mountCraftTest() fills it after each
// redraw. The print view and the camera view sit over the whole app (like the songbook's
// sheet), and the back gesture closes them.

import { esc } from './ctx.js';
import { PAGES, VERSIONS } from './craftpages.js';
import { pageSvg, PATCHES, PAPER } from './craftpage.js';
import { scanPage, spriteRgba } from './pagescan.js';
import { walks } from './craftrig.js';
import { openCamera, closeCamera, cameraState, fileButtons, readPhoto } from './craftcam.js';
import { pixelCanvas, nameRgba, livePuppet, playStrip } from './craftshow.js';

const FOX = PAGES.find((p) => p.id === 'oak-fox') || PAGES[0];
const SHEETS = { fox: { t: FOX, name: 'Fox page' }, patches: { t: PATCHES, name: 'Color test page' } };
const ALL = [...VERSIONS, PATCHES];   // every page that can be scanned: older drawings of a page too
/** The sheet a scan read: the page's version with the number on the paper. */
const sheetOf = (scan) => ALL.find((p) => p.id === scan.page && p.n === scan.n) || ALL.find((p) => p.id === scan.page) || null;
const OWNER = 'test';       // the camera view (craftcam.js) is this page's while it opens it

const C = {
  phase: 'home',   // 'home' | 'busy' | 'result'
  result: null,    // { scan, from, size, used, frames, grabMs, wallMs, at, live }
  anim: null,      // { A, B } the scanned animal as live puppets (craftshow.js livePuppet)
  look: 'A',
  copied: '',      // '' | 'ok' | 'fail'
  walk: null,      // the walk on the grass (craftshow.js playStrip)
};
let printEl = null;

/** The test page's screen. The live parts are filled in by mountCraftTest(). */
export function viewCraft() {
  return `
    <div class="screen craft">
      <header class="top row">
        <button class="btn ghost round" data-action="craft-back" aria-label="Back">←</button>
        <h1 class="grow">Craft House camera test</h1>
      </header>
      <div id="craft-test"></div>
    </div>`;
}

/** For tests: what the page is doing. */
export function craftTestState() {
  const s = C.result?.scan; const cam = cameraState(); const mine = cam.owner === OWNER;
  return { phase: C.phase, camera: mine ? cam.state : 'closed', found: mine ? cam.found : 0, grabbing: mine && cam.grabbing, print: Boolean(printEl && !printEl.hidden), ok: s ? s.ok : null, page: s?.page || null, markers: s?.markers ?? null, frames: C.result?.frames ?? 0, walking: Boolean(C.walk), steps: C.walk?.steps || 0, look: C.look, wake: mine && cam.wake };
}

export function mountCraftTest(root) {
  const el = root.querySelector('#craft-test');
  if (!el) { leave(); return; }
  if (!el.dataset.live) {
    el.dataset.live = '1';
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    paint();
  }
}

/** The parent left the page: camera off, print view shut, the result forgotten. */
function leave() {
  closeCamera(OWNER);
  if (printEl && !printEl.hidden) closePrint();
  stopWalk();
  C.phase = 'home'; C.result = null; C.anim = null; C.copied = ''; C.look = 'A';
}

const root = () => document.getElementById('craft-test');
const nextPaint = () => new Promise((done) => { const t = setTimeout(done, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); done(); })); });
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const ms = (v) => `${Math.round(v)} ms`;

// ---------- the print view ----------

function openPrint(which) {
  const sheet = SHEETS[which]; if (!sheet) return;
  printEl ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'cr-print', hidden: true }));
  const already = !printEl.hidden && history.state?.kqCraft === 'print';
  printEl.innerHTML = `<div class="cr-bar">
      <button class="btn ghost" data-cr="print-close">◂ Back</button>
      <b class="cr-title">${esc(sheet.name)}</b>
      <span class="cr-sp"></span>
      <button class="btn" data-cr="print-go">🖨️ Print</button>
    </div>
    <p class="cr-note">Print on Letter paper at full size: scale 100%, not "fit to page". Color, or black and white, both work.</p>
    <div class="cr-pages"><div class="cr-page" data-sheet="${which}">${pageSvg(sheet.t, { set: 'Kid Quest camera test' })}</div></div>`;
  if (!printEl.dataset.live) { printEl.dataset.live = '1'; printEl.addEventListener('click', onClick); }
  printEl.hidden = false;
  printEl.scrollTop = 0;
  document.documentElement.classList.add('cr-print-open');
  fitPrint();
  // the back gesture closes the view, not the app
  if (!already) history.pushState({ ...(history.state || {}), kqCraft: 'print' }, '');
}
function hidePrint() {
  if (!printEl) return;
  printEl.hidden = true; printEl.innerHTML = '';
  document.documentElement.classList.remove('cr-print-open');
}
function closePrint() {
  const back = history.state?.kqCraft === 'print';
  hidePrint();
  if (back) history.back();
}
/** The 8.5-inch sheet zoomed to fit the screen; printing uses its real size. */
function fitPrint() {
  if (!printEl || printEl.hidden) return;
  printEl.style.setProperty('--k', Math.min(1, (window.innerWidth - 24) / (8.5 * 96)).toFixed(3));
}

// ---------- the camera (craftcam.js), and a photo instead ----------

function openCam() {
  if (C.phase === 'busy') return;
  openCamera({ owner: OWNER, onFrames: (frames, info) => runScan(frames, info), onPhoto: fromFile, onBack: closedEarly });
}

// The camera was closed before it grabbed the page: when it had been looking, the report says how the looks went.
function closedEarly(record) {
  if (!record?.looks || C.phase === 'busy') return;
  stopWalk();
  C.result = { scan: { ok: false, reason: 'closed', text: 'The camera was closed before it found the page.' }, from: 'live camera', size: record.size, used: record.size, frames: 0, record, at: new Date() };
  C.phase = 'result'; C.copied = '';
  paint(); window.scrollTo(0, 0);
}

async function fromFile(file, how) {
  if (!file || C.phase === 'busy') return;
  closeCamera(OWNER);
  C.phase = 'busy'; C.result = null; stopWalk(); paint(); window.scrollTo(0, 0);
  const photo = await readPhoto(file);
  if (!photo) {
    C.phase = 'result'; C.result = { scan: { ok: false, reason: 'photo', text: 'That file could not be opened as a picture.' }, from: `photo (${how})`, size: [0, 0], used: [0, 0], frames: 0, at: new Date() };
    paint(); return;
  }
  await runScan([photo.frame], { from: `photo (${how})`, size: photo.size, used: photo.used });
}

// ---------- the scan ----------

async function runScan(frames, info) {
  C.phase = 'busy'; C.result = null; C.copied = ''; stopWalk(); paint(); window.scrollTo(0, 0);
  await nextPaint();   // "Bringing it to life" shows before the tablet is busy for a second or two
  const t0 = performance.now(); let scan;
  try { scan = scanPage(frames, ALL); } catch (e) { scan = { ok: false, reason: 'error', text: `The scan stopped: ${e?.message || e}` }; }
  const wallMs = performance.now() - t0;
  C.anim = null;
  const t = scan.ok && sheetOf(scan);
  if (t && scan.lookA) {
    try {
      C.anim = { A: livePuppet(scan.lookA, t), B: livePuppet(scan.lookB, t) };
    } catch (e) { C.anim = null; scan.puppetError = String(e?.message || e); }
  }
  C.result = { scan, ...info, frames: frames.length, wallMs, at: new Date() };
  C.phase = 'result'; C.look = 'A';
  paint();
  window.scrollTo(0, 0);
}

// ---------- events ----------

function onClick(e) {
  const b = e.target.closest('[data-cr]'); if (!b) return;
  const what = b.dataset.cr;
  if (what === 'print') openPrint(b.dataset.sheet);
  else if (what === 'print-close') closePrint();
  else if (what === 'print-go') window.print();
  else if (what === 'scan' || what === 'again') openCam();
  else if (what === 'look') { C.look = b.dataset.look === 'B' ? 'B' : 'A'; root()?.querySelectorAll('[data-cr="look"]').forEach((x) => x.classList.toggle('on', x.dataset.look === C.look)); }
  else if (what === 'copy') copyReport();
  else if (what === 'home') { stopWalk(); C.phase = 'home'; C.result = null; paint(); }
}

function onChange(e) {
  const input = e.target.closest('[data-cr-file]'); if (!input) return;
  const file = input.files?.[0]; const how = input.dataset.crFile;
  input.value = '';
  fromFile(file, how);
}

window.addEventListener('popstate', () => { if (printEl && !printEl.hidden) hidePrint(); });
window.addEventListener('resize', () => {
  fitPrint();
  if (C.phase === 'result' && root()) drawResult();
});

// ---------- drawing the page ----------

function paint() {
  const el = root(); if (!el) return;
  el.dataset.crState = C.phase === 'result' ? (C.result?.scan?.ok ? 'result' : 'failed') : C.phase;
  const top = C.phase === 'busy' ? busyHtml() : C.phase === 'result' ? resultHtml() : '';
  el.innerHTML = `${top}
    <div class="card cr-step">
      <h2>1. Print</h2>
      <p class="muted small">Print on plain Letter paper at full size. Have a kid color the fox, and the color test page with the pencils, crayons and markers they use most.</p>
      <div class="row wrap">
        <button class="btn" data-cr="print" data-sheet="fox">🖨️ Fox page</button>
        <button class="btn ghost" data-cr="print" data-sheet="patches">🖨️ Color test page</button>
      </div>
    </div>
    <div class="card cr-step">
      <h2>2. Scan</h2>
      <p class="muted small">Lay the page flat in good light. Hold the tablet over it until all five black squares turn green. It takes the pictures by itself.</p>
      <button class="btn huge" data-cr="scan">📷 Scan a page</button>
      <div class="row wrap cr-files">${fileButtons()}</div>
    </div>
    <div class="card">
      <h2>Things to try</h2>
      <ol class="small listen-tries">
        <li>Scan by day near a window, and at night under a lamp.</li>
        <li>Scan from straight above, then tilted a little.</li>
        <li>Put a thumb over one black square: four are enough.</li>
        <li>Try the camera app photo too, and one from a phone.</li>
        <li>Copy the report after each scan and send it, with which look you like best.</li>
      </ol>
      <p class="muted small">Nothing is saved, and the kids' data is not touched. The camera turns off when you leave its view.</p>
    </div>`;
  if (C.phase === 'result') drawResult();
}

const busyHtml = () => `
    <div class="card cr-busy" aria-live="polite">
      <div class="cr-spark" aria-hidden="true">✨</div>
      <h2>Bringing it to life...</h2>
      <p class="muted small">Reading the page. This can take a few seconds.</p>
    </div>`;

function resultHtml() {
  const { scan } = C.result;
  if (!scan.ok) {
    return `
    <div class="card cr-result cr-fail" data-cr-result="failed">
      <h2>That page could not be read</h2>
      <p>${esc(scan.text || 'No page was found.')}</p>
      <p class="muted small">Check that all five black squares are in the picture, the page is flat, and the light is good.</p>
      <button class="btn huge" data-cr="again">📷 Scan again</button>
    </div>
    ${numbersHtml()}`;
  }
  if (scan.kind === 'patches') return `${patchesHtml()}${numbersHtml()}`;
  const t = sheetOf(scan);
  return `
    <div class="card cr-result" data-cr-result="animal">
      <h2>${esc(t?.name || scan.page)}: ${t?.kind === 'home' ? 'here it is!' : "it's alive!"}</h2>
      <div class="cr-looks">
        <figure><div class="cr-px" data-sprite="A"></div><figcaption><b>Look A</b> the real coloring</figcaption></figure>
        <figure><div class="cr-px" data-sprite="B"></div><figcaption><b>Look B</b> one color a part</figcaption></figure>
      </div>
      <div class="cr-walk" data-walk></div>
      <div class="row cr-switch">
        <span class="small">${!t || t.kind === 'home' ? 'Showing' : walks(t) ? 'Walking' : t.moves === 'hop' ? 'Hopping' : 'Perching'}:</span>
        <span class="cr-seg"><button class="${C.look === 'A' ? 'on' : ''}" data-cr="look" data-look="A">Look A</button><button class="${C.look === 'B' ? 'on' : ''}" data-cr="look" data-look="B">Look B</button></span>
      </div>
      ${scan.puppetError ? `<p class="listen-error small">The walk could not be made: ${esc(scan.puppetError)}</p>` : ''}
      <div class="cr-boxes">
        <figure><div class="cr-px" data-box="name"></div><figcaption>Name box${scan.name?.blank ? ': nothing written' : ''}</figcaption></figure>
        <figure><div class="cr-px" data-box="snack"></div><figcaption>${scan.snack ? 'Snack' : 'Snack: nothing drawn'}</figcaption></figure>
      </div>
      <button class="btn huge" data-cr="again">📷 Scan again</button>
    </div>
    ${numbersHtml()}`;
}

const MEDIA_ROWS = [['pencil', 'soft', 'Pencil, soft'], ['pencil', 'hard', 'Pencil, hard'], ['crayon', 'soft', 'Crayon, soft'], ['crayon', 'hard', 'Crayon, hard'], ['marker', '', 'Marker'], ['paper', '', 'Left white']];
const hex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
function patchesHtml() {
  const list = C.result.scan.patches; const hues = [...new Set(list.map((p) => p.hue))];
  const rows = MEDIA_ROWS.filter(([m, p]) => list.some((x) => x.medium === m && (x.press || '') === p));
  return `
    <div class="card cr-result" data-cr-result="patches">
      <h2>Color test: what the scan read</h2>
      <p class="muted small">Each box shows the color read, with how light it is (1 is paper white), how much color it has, and how patchy it is.</p>
      <div class="cr-grid-wrap"><table class="cr-grid">
        <thead><tr><th></th>${hues.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(([m, pr, label]) => `<tr><th>${esc(label)}</th>${hues.map((h) => {
    const p = list.find((x) => x.medium === m && (x.press || '') === pr && x.hue === h);
    if (!p) return '<td></td>';
    return `<td class="cr-patch${p.paper ? ' paper' : ''}" data-patch="${esc(p.id)}"><i style="background:${hex(p.rgb)}"></i><code>${hex(p.rgb)}</code><small>light ${p.light.toFixed(2)}<br>color ${p.tint.toFixed(2)}<br>patchy ${p.rough.toFixed(2)}${p.paper ? '<br><b>reads as paper</b>' : ''}</small></td>`;
  }).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <button class="btn huge" data-cr="again">📷 Scan again</button>
    </div>`;
}

/** The numbers as rows: [label, value]. */
function numbers() {
  const r = C.result; const s = r.scan; const t = sheetOf(s);
  const out = [];
  out.push(['Page read', s.ok ? `${t?.name || s.page} (page ${s.n})` : `none (${s.reason})`]);
  if (s.ok) out.push(['Black squares found', `${s.markers} of 5`]);
  const used = (s.frames || []).filter((f) => f.ok).length;
  out.push(['Pictures used', `${used} of ${r.frames}`]);
  out.push(['From', r.from]);
  out.push([r.from === 'live camera' ? 'Camera size' : 'Photo size', `${r.size[0]} × ${r.size[1]}${r.used && (r.used[0] !== r.size[0]) ? `, scanned at ${r.used[0]} × ${r.used[1]}` : ''}`]);
  if (r.grabMs !== undefined) out.push(['Holding still to grabbed', ms(r.grabMs)]);
  const L = r.record;
  if (L) {
    const secs = (v, none) => (v === null || v === undefined ? none : `${v} s`);
    out.push(['Camera focus', `${L.focus?.now || 'not told'}${L.focus?.can?.length ? ` (it can: ${L.focus.can.join(', ')})` : ''}`]);
    out.push(['Live looks', `${L.looks} in ${L.secs} s, ${L.msPerLook} ms each`]);
    out.push(['First black square', secs(L.seen, 'never')]);
    out.push(['Whole page found', secs(L.page, 'never')]);
    out.push(['Ready to grab', secs(L.ready, 'never')]);
    out.push(['Squares seen per look', L.counts.map((n, k) => `${k}: ${n}`).join(', ')]);
    out.push(['Hints shown', Object.entries(L.hints).map(([k, v]) => `${k} ${v}`).join(', ')]);
  }
  if (s.timings) out.push(['Time per step', Object.entries(s.timings).filter(([k]) => k !== 'total').map(([k, v]) => `${k} ${Math.round(v)}`).join(', ') + ' ms']);
  if (s.timings) out.push(['Scan time', ms(s.timings.total)]);
  if (r.wallMs !== undefined) out.push(['Wait on this device', ms(r.wallMs)]);
  if (s.ok && s.kind !== 'patches') {
    out.push(['Packed size', `${s.bytes} bytes`]);
    out.push(['Colors (look A)', `${s.lookA.pal.length}: ${s.lookA.pal.join(' ')}`]);
    out.push(['Part colors (look B)', Object.entries(s.lookB.colors).map(([k, v]) => `${k} ${v}`).join(', ')]);
    out.push(['Sprite size', `${s.lookA.w} × ${s.lookA.h}`]);
    out.push(['Name box', s.name ? (s.name.blank ? 'blank' : 'written') : 'none']);
    out.push(['Snack box', s.snack ? `drawn, ${s.snack.pal.length} colors` : 'nothing drawn']);
  }
  if (s.stats) {
    const st = [];
    if (s.stats.colored !== undefined) st.push(`colored ${pct(s.stats.colored)}`);
    if (s.stats.glare !== undefined) st.push(`shiny ${pct(s.stats.glare)}`);
    if (s.stats.paper !== undefined) st.push(`paper brightness ${s.stats.paper} of 255`);
    out.push(['Stats', st.join(', ')]);
  }
  out.push(['Warnings', s.warnings?.length ? s.warnings.map((w) => w.text).join(' ') : 'none']);
  return out;
}

function reportText() {
  const r = C.result; const s = r.scan; const d = r.at;
  const p2 = (n) => String(n).padStart(2, '0');
  const lines = ['Kid Quest, Craft House camera test', `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`];
  for (const [k, v] of numbers()) lines.push(`${k}: ${v}`);
  if (s.ok && s.kind === 'patches') {
    lines.push('Boxes (color, light, color amount, patchy, reads as paper):');
    for (const p of s.patches) lines.push(`  ${p.id}: ${hex(p.rgb)} rgb ${p.rgb.join(',')}, light ${p.light.toFixed(3)}, color ${p.tint.toFixed(3)}, patchy ${p.rough.toFixed(3)}${p.paper ? ', paper' : ''}`);
  }
  if (s.ok && s.frames) lines.push(`Frames: ${s.frames.map((f, i) => `${i + 1} ${f.ok ? `ok, ${f.found} squares` : 'no page'}`).join('; ')}`);
  lines.push(`Screen: ${window.innerWidth} × ${window.innerHeight} at ${window.devicePixelRatio || 1}x`);
  lines.push(`Browser: ${navigator.userAgent}`);
  return lines.join('\n');
}

function numbersHtml() {
  const text = reportText();
  return `
    <div class="card cr-numbers">
      <h2>The numbers</h2>
      <div class="cr-rows">${numbers().map(([k, v]) => `<div class="listen-row"><span>${esc(k)}</span><b data-num="${esc(k)}">${esc(v)}</b></div>`).join('')}</div>
      <div class="row wrap cr-copy">
        <button class="btn" data-cr="copy">📋 Copy report</button>
        <span class="small" data-copied>${C.copied === 'ok' ? 'Copied. Paste it into a chat.' : C.copied === 'fail' ? 'Copying is blocked here. Select all the text below and copy it.' : ''}</span>
      </div>
      <textarea class="cr-report" readonly ${C.copied === 'fail' ? '' : 'hidden'} rows="10" aria-label="Report">${esc(text)}</textarea>
    </div>`;
}

async function copyReport() {
  const text = reportText(); let ok = false;
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch { ok = false; }
  C.copied = ok ? 'ok' : 'fail';
  const el = root(); if (!el) return;
  const say = el.querySelector('[data-copied]'); const box = el.querySelector('.cr-report');
  if (say) say.textContent = ok ? 'Copied. Paste it into a chat.' : 'Copying is blocked here. Select all the text below and copy it.';
  if (box && !ok) { box.hidden = false; box.focus(); box.select(); }
}

// ---------- pictures in crisp pixels (craftshow.js) ----------

function drawResult() {
  const el = root(); const s = C.result?.scan; if (!el || !s?.ok || s.kind === 'patches') return;
  for (const box of el.querySelectorAll('[data-sprite]')) {
    const look = box.dataset.sprite === 'B' ? s.lookB : s.lookA;
    box.replaceChildren(pixelCanvas(spriteRgba(look), look.w, look.h, box.clientWidth || 128, 12, PAPER));
  }
  const name = el.querySelector('[data-box="name"]');
  if (name && s.name) {
    name.replaceChildren(pixelCanvas(nameRgba(s.name), s.name.w, s.name.h, name.clientWidth || 96, 6));
  }
  const snack = el.querySelector('[data-box="snack"]');
  if (snack) snack.replaceChildren(s.snack ? pixelCanvas(spriteRgba(s.snack, null), s.snack.w, s.snack.h, Math.min(snack.clientWidth || 96, 200), 8, PAPER) : Object.assign(document.createElement('div'), { className: 'cr-empty' }));
  startWalk();
}

// ---------- the walk across the grass (craftshow.js playStrip) ----------

function startWalk() {
  stopWalk();
  const box = root()?.querySelector('[data-walk]'); if (!box || !C.anim) return;
  C.walk = playStrip(box, () => C.anim[C.look]);
}
function stopWalk() { C.walk?.stop(); C.walk = null; }
