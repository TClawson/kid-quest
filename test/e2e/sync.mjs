// Family sync, end to end against the Firebase emulators: a parent's phone
// starts a family, a kid's tablet joins with a code and uploads its progress,
// changes flow both ways (also after being offline), a second parent joins, a
// shared screen (the buddy station) joins with every kid, a kid's tablet
// switches to another code, a kept living picture reaches a fresh tablet, a sibling's tablet
// visits it, and a parent removes it from every device.
// Run: npm run test:e2e
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { serve } from '../helpers/serve.mjs';
import { emptyState, defaultTasks, addDays } from '../../js/logic.js';
import { TEST_DAY, TEST_NOW, at } from '../helpers/clock.mjs';
import { openKid, openParents, doChore, closePops } from '../helpers/open-kid.mjs';

const pinHash = (pin) => `sha256:${createHash('sha256').update(`kidquest:${pin}`).digest('hex')}`;
const site = await serve('.');
const browser = await chromium.launch();
const errors = [];
const T0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);

async function device(name, { email, saved } = {}) {
  const ctx = await browser.newContext();
  // Every device's clock starts on the test's day (see clock.mjs). The emulators keep real time,
  // and a join code is good for 30 minutes by the server's clock (firestore.rules), so a device
  // must not be far behind it: its clock starts at noon, or at the real time once that is later
  // (never past 23:45, so the run still can't reach the next day).
  await ctx.clock.install({ time: new Date(Math.min(Math.max(TEST_NOW, Date.now()), at(TEST_DAY, '23:45').getTime())) });
  await ctx.addInitScript(([testEmail]) => {
    localStorage.setItem('kidquest.emulator', '1');
    if (testEmail) window.__kidQuestTestEmail = testEmail;
  }, [email || '']);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && /FirebaseError|Kid Quest/.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 200)}`); });
  page.on('console', (m) => { if (process.env.E2E_DEBUG) log(`${name} console.${m.type()}: ${m.text().slice(0, 300)}`); });
  await page.goto(site.url);
  if (saved) {
    await page.evaluate((s) => localStorage.setItem('kidquest.v1', JSON.stringify(s)), saved);
    await page.reload();
  }
  return { ctx, page };
}

async function typePin(page, pin) {
  for (const d of pin) await page.click(`[data-pin="${d}"]`);
}

async function openSettings(page, pin) {
  if (await page.locator('[data-action="parent-exit"]').count()) await page.click('[data-action="parent-exit"]');
  await openParents(page);
  // a phone signed in to the family as a parent opens Parents without the PIN; any other device asks for it
  const role = await page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud') || 'null')?.role);
  if (role === 'parent') assert.equal(await page.locator('#modal .pin').count(), 0, 'no PIN on a parent phone');
  else await typePin(page, pin);
  await page.click('[data-action="tab"][data-tab="settings"]');
}

const stateOf = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.kidQuest.state)));

async function until(what, fn, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    try { if (await fn()) return; } catch { /* page reloading */ }
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function getCode(page, kind) {
  await page.click(`[data-action="family-invite-${kind}"]`);
  if (kind === 'kid') await page.click('[data-action="family-invite-for"][data-kid=""]');
  const code = (await page.locator('.join-code').textContent({ timeout: 10000 })).trim();
  await page.click('[data-action="modal-close"]');
  return code;
}

// The emulator's copy of a document or collection, read past the rules (as the owner).
async function serverDocs(path) {
  const r = await fetch(`http://127.0.0.1:8180/v1/projects/demo-kid-quest/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } });
  assert.ok(r.ok, `reading ${path}: ${r.status}`);
  return r.json();
}

const cfgOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud') || 'null'));

async function joinWith(page, code) {
  await page.click('[data-action="family-join"]');
  await page.fill('[data-join-code]', code);
  await Promise.all([page.waitForEvent('load', { timeout: 20000 }), page.click('[data-action="family-join-go"]')]);
}

try {
  const today = TEST_DAY;
  // ---- Only allowed Google accounts can start a family (set up in the console in real life)
  await fetch('http://127.0.0.1:8180/v1/projects/demo-kid-quest/databases/(default)/documents/allowedParents?documentId=mom@example.com', {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: '{"fields":{}}',
  }).then((r) => assert.ok(r.ok, `seeding allowedParents: ${r.status}`));

  // ---- Mom's phone: fresh install, choose PIN, start a family
  const mom = await device('mom', { email: 'mom@example.com' });
  await mom.page.click('[data-action="setup-pin"]');
  await typePin(mom.page, '1234');
  await typePin(mom.page, '1234');
  await mom.page.click('[data-action="tab"][data-tab="settings"]');
  await mom.page.click('[data-action="family-create"]');
  await mom.page.waitForSelector('[data-action="modal-yes"]', { timeout: 10000 });
  await Promise.all([mom.page.waitForEvent('load', { timeout: 20000 }), mom.page.click('[data-action="modal-yes"]')]);
  const momCfg = await mom.page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud')));
  assert.equal(momCfg.role, 'parent');
  log('✓ family created');

  // ---- Ava's tablet: has its own progress (two past days, a purchase) and its own PIN
  const saved = emptyState();
  saved.settings.pinHash = pinHash('1111');
  saved.settings.music = false;
  const tasks = defaultTasks();
  const [teeth, bed] = tasks;
  saved.kids.push({ id: 'kid_ava', name: 'Ava', color: '#ff6b6b', tasks, startDate: addDays(today, -2), owned: ['hat'], spent: 40 });
  saved.log[addDays(today, -1)] = { kid_ava: { tasks: { [teeth.id]: { status: 'done' } } } };
  saved.log[addDays(today, -2)] = { kid_ava: { tasks: { [bed.id]: { status: 'done' } }, excused: true } };
  const ava = await device('ava', { saved });

  await openSettings(mom.page, '1234');
  const kidCode = await getCode(mom.page, 'kid');
  await openSettings(ava.page, '1111');
  await joinWith(ava.page, kidCode);
  const avaCfg = await ava.page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud')));
  assert.deepEqual([avaCfg.role, avaCfg.kidId, avaCfg.familyId], ['kid', 'kid_ava', momCfg.familyId]);
  log('✓ kid tablet joined with a code');

  // Mom's phone gets Ava with all her history; Ava's tablet takes the family PIN
  // and keeps its own device settings.
  await until('Ava on mom’s phone', async () => (await stateOf(mom.page)).kids.some((k) => k.id === 'kid_ava'));
  const momView = await stateOf(mom.page);
  assert.equal(momView.kids.find((k) => k.id === 'kid_ava').spent, 40);
  assert.equal(momView.log[addDays(today, -2)].kid_ava.excused, true);
  await until('family PIN on Ava’s tablet', async () => (await stateOf(ava.page)).settings.pinHash === pinHash('1234'));
  const avaView = await stateOf(ava.page);
  assert.equal(avaView.settings.music, false, 'device setting kept');
  assert.equal(avaView.kids.length, 1, 'kid tablet only holds its kid');
  const legacy = await ava.page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')));
  assert.equal(legacy.settings.pinHash, pinHash('1111'), 'original local copy untouched');
  log('✓ progress uploaded, PIN shared, old copy kept');

  // ---- Ava ticks a task; mom sees it
  if (await ava.page.locator('[data-action="parent-exit"]').count()) await ava.page.click('[data-action="parent-exit"]');
  await openKid(ava.page, '[data-action="open-kid"]');
  await doChore(ava.page, teeth.id);
  await until('teeth on mom’s phone', async () => (await stateOf(mom.page)).log[today]?.kid_ava?.tasks[teeth.id]?.status === 'done');
  log('✓ kid change reaches parent');

  // ---- Ava offline ticks another task while mom excuses the same day: both survive
  await ava.ctx.setOffline(true);
  await doChore(ava.page, bed.id);
  await mom.page.evaluate((day) => {
    const s = window.kidQuest.state;
    s.log[day].kid_ava.excused = true;
    window.kidQuest.save();
  }, today);
  await new Promise((r) => setTimeout(r, 1000));
  await ava.ctx.setOffline(false);
  const merged = async (page) => {
    const e = (await stateOf(page)).log[today]?.kid_ava;
    return e?.excused === true && e.tasks[bed.id]?.status === 'done' && e.tasks[teeth.id]?.status === 'done';
  };
  await until('merge on mom’s phone', () => merged(mom.page));
  await until('merge on Ava’s tablet', () => merged(ava.page));
  log('✓ offline change syncs and merges with a parent change');

  // ---- Both devices create the same new day while Ava is offline: neither
  // device's change is lost (a whole-document create used to replace the other)
  const fresh = addDays(today, -5);
  await ava.ctx.setOffline(true);
  await ava.page.evaluate(([day, id]) => {
    const s = window.kidQuest.state;
    s.log[day] = { kid_ava: { tasks: { [id]: { status: 'done' } } } };
    window.kidQuest.save();
  }, [fresh, teeth.id]);
  await mom.page.evaluate((day) => {
    const s = window.kidQuest.state;
    s.log[day] = { kid_ava: { tasks: {}, excused: true } };
    window.kidQuest.save();
  }, fresh);
  await new Promise((r) => setTimeout(r, 1500));
  await ava.ctx.setOffline(false);
  const bothNew = async (page) => {
    const e = (await stateOf(page)).log[fresh]?.kid_ava;
    return e?.excused === true && e.tasks?.[teeth.id]?.status === 'done';
  };
  await until('new day merged on mom’s phone', () => bothNew(mom.page));
  await until('new day merged on Ava’s tablet', () => bothNew(ava.page));
  log('✓ a day created on two devices at once keeps both changes');

  // ---- Ava buys two things in a row while a parent's change waits behind the buy
  // dialog: both purchases stick (the held-back update used to undo the first one)
  await mom.page.evaluate((day) => {
    const s = window.kidQuest.state;
    for (let i = 3; i <= 20; i += 1) {
      const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      s.log[key] = { kid_ava: { tasks: Object.fromEntries(s.kids[0].tasks.map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
    }
    window.kidQuest.save();
  }, today);
  await until('coins on Ava’s tablet', async () => Object.keys((await stateOf(ava.page)).log).length > 15);
  await ava.page.evaluate(() => document.querySelector('[data-action="modal-close"]')?.click());
  await ava.page.evaluate(() => document.querySelector('.k-hud [data-action="wardrobe"]').click());
  await ava.page.click('[data-action="wardrobe-slot"][data-slot="home"]');
  await ava.page.click('[data-action="wardrobe-item"][data-id="home-chair-bean-blue-plain"]');
  await ava.page.waitForSelector('[data-action="buy-confirm"]');
  await mom.page.evaluate((day) => { window.kidQuest.state.log[day].kid_ava.note = 'nice work'; window.kidQuest.save(); }, today);
  await new Promise((r) => setTimeout(r, 1500)); // the parent's change arrives while the dialog is open
  await ava.page.click('[data-action="buy-confirm"]');
  await ava.page.evaluate(async () => {
    document.querySelector('[data-action="wardrobe-item"][data-id="home-art-fish"]').click();
    await new Promise((r) => setTimeout(r, 300));
    document.querySelector('[data-action="buy-confirm"]').click();
  });
  const both = async (page) => {
    const s = await stateOf(page);
    const k = s.kids.find((x) => x.id === 'kid_ava');
    return ['home-chair-bean-blue-plain', 'home-art-fish'].every((id) => k.owned.includes(id)) && k.spent === 40 + 90 + 60 && s.log[today].kid_ava.note === 'nice work';
  };
  await until('both purchases on Ava’s tablet', () => both(ava.page));
  await until('both purchases on mom’s phone', () => both(mom.page));
  await ava.page.click('[data-action="wardrobe-back"]');
  log('✓ two purchases in a row both stick');

  // ---- Mom adds Ben on her phone; Ben visits Ava's village wearing his outfit
  // (Ava made her bed in the house: she walks out the door to the village, where visitors come)
  await closePops(ava.page);
  if (await ava.page.locator('.house').count()) {
    await ava.page.locator('.house .h-spot[data-spot="door"]').evaluate((b) => b.click());
    await ava.page.waitForSelector('.village .village-view', { timeout: 20000 });
  }
  await mom.page.evaluate(() => {
    const s = window.kidQuest.state;
    s.kids.push({ id: 'kid_ben', name: 'Ben', color: '#4dabf7', tasks: [], startDate: s.kids[0].startDate, seenUnlocks: [], buddy: { species: 'bear', outfit: {} } });
    window.kidQuest.save();
  });
  const visitor = ava.page.locator('.village .v-visitor');
  await until('Ben visiting Ava', async () => (await visitor.count()) === 1 && (await visitor.locator('.visitor-name').textContent()) === 'Ben');
  const plain = await visitor.locator('.v-vbuddy').innerHTML();
  await mom.page.evaluate(() => {
    window.kidQuest.state.kids.find((k) => k.id === 'kid_ben').buddy.outfit.hat = 'hat-party';
    window.kidQuest.save();
  });
  await until('Ben’s new hat in Ava’s village', async () => (await visitor.locator('.v-vbuddy').innerHTML()) !== plain);
  assert.equal((await stateOf(ava.page)).kids.length, 1, 'visitors are not added to the kid tablet’s own kids');
  log('✓ another kid visits, wearing their current outfit');

  // ---- Dad joins from a fresh phone with a parent code
  const parentCode = await (async () => { await openSettings(mom.page, '1234'); return getCode(mom.page, 'parent'); })();
  const dad = await device('dad', { email: 'dad@example.com' });
  await joinWith(dad.page, parentCode);
  await until('family on dad’s phone', async () => {
    const s = await stateOf(dad.page);
    return s.kids.some((k) => k.id === 'kid_ava') && s.settings.pinHash === pinHash('1234');
  });
  await dad.page.waitForSelector('[data-action="open-kid"]', { timeout: 10000 });
  log('✓ second parent joins and sees the family');

  // ---- The buddy station: a fresh device with no kids joins as a shared screen
  // from the welcome screen, and gets every kid in the family
  await mom.page.evaluate(() => {
    const ben = window.kidQuest.state.kids.find((k) => k.id === 'kid_ben');
    ben.tasks.push({ id: 'ben_fish', name: 'Feed the fish', icon: '🐟', period: 'morning', days: [0, 1, 2, 3, 4, 5, 6], verify: 'self', minutes: 0 });
    window.kidQuest.save();
  });
  await openSettings(mom.page, '1234');
  assert.equal(await mom.page.locator('[data-action="family-switch"]').count(), 0, 'no switching on a parent phone');
  const sharedCode = await getCode(mom.page, 'shared');
  assert.match(sharedCode, /^S[A-Z0-9]{3}-[A-Z0-9]{4}$/);
  // in the database it is a kid code with shared: true, so the rules need no change
  const codeDoc = await serverDocs(`joinCodes/${sharedCode.replace('-', '')}`);
  assert.deepEqual([codeDoc.fields.role.stringValue, codeDoc.fields.shared.booleanValue, 'nullValue' in codeDoc.fields.kidId], ['kid', true, true]);
  const station = await device('station');
  await joinWith(station.page, sharedCode);
  const stationCfg = await cfgOf(station.page);
  assert.deepEqual(stationCfg, { familyId: momCfg.familyId, role: 'shared', kidId: null, email: null });
  await until('every kid on the station', async () => {
    const s = await stateOf(station.page);
    return ['kid_ava', 'kid_ben'].every((id) => s.kids.some((k) => k.id === id)) && s.settings.pinHash === pinHash('1234')
      && s.log[today]?.kid_ava?.tasks[teeth.id]?.status === 'done' && s.log[addDays(today, -2)]?.kid_ava?.excused === true;
  });
  const members = (await serverDocs(`families/${momCfg.familyId}/members`)).documents;
  const sharedMember = members.find((m) => m.fields.shared?.booleanValue === true);
  assert.deepEqual([sharedMember.fields.role.stringValue, sharedMember.fields.name.stringValue], ['kid', 'Shared screen']);
  log('✓ a shared screen joins with every kid');

  // a chore Ava ticks on her tablet shows on the station
  await closePops(ava.page);
  await doChore(ava.page, tasks[2].id);
  await until('Ava’s floor on the station', async () => (await stateOf(station.page)).log[today]?.kid_ava?.tasks[tasks[2].id]?.status === 'done');
  // Ben ticks a chore on the station; mom's phone gets it
  await openKid(station.page, '[data-action="open-kid"][data-id="kid_ben"]');
  await doChore(station.page, 'ben_fish');
  await until('Ben’s chore on mom’s phone', async () => (await stateOf(mom.page)).log[today]?.kid_ben?.tasks.ben_fish?.status === 'done');
  log('✓ changes flow between a kid’s tablet, the station and a parent’s phone');

  // Parents on the station still asks for the PIN (mom's phone doesn't: see openSettings).
  // That was Ben's last chore of the day, so the party card opens a moment after it, over the
  // villager's talk box: wait for the card, then close both, so the menu is free.
  await station.page.waitForSelector('#modal:not([hidden]) [data-action="modal-close"]', { timeout: 10000 });
  for (let i = 0; i < 5 && await station.page.locator('#modal:not([hidden]), .v-dialog:not([hidden])').count(); i += 1) {
    await closePops(station.page);
    await station.page.waitForTimeout(200);
  }
  await openParents(station.page);
  await station.page.waitForSelector('#modal .pin', { timeout: 10000 });
  await typePin(station.page, '1234');
  await station.page.click('[data-action="tab"][data-tab="settings"]');
  const stationCard = station.page.locator('.card', { has: station.page.locator('h2', { hasText: 'Family sync' }) });
  assert.match(await stationCard.textContent(), /as a shared screen \(all the kids\)/);
  assert.equal(await stationCard.locator('[data-action="family-invite-kid"]').count(), 0, 'no codes made on a shared screen');
  assert.equal(await stationCard.locator('[data-action="family-switch"]').count(), 1);
  await mom.page.click('[data-action="parent-exit"]');
  await openParents(mom.page);
  await mom.page.waitForSelector('.screen.parent', { timeout: 10000 });
  assert.equal(await mom.page.locator('#modal .pin').count(), 0, 'mom’s phone opens Parents without the PIN');
  log('✓ the station keeps the parent PIN and says it is a shared screen');

  // ---- Switch to another code: a wrong code leaves Ava's tablet as it was, a parent
  // code is refused, and a shared code turns it into a shared screen with every kid
  const membersBefore = members.length;
  await openSettings(ava.page, '1234');
  await ava.page.click('[data-action="family-switch"]');
  await ava.page.fill('[data-join-code]', 'SAAAA-BBBB');
  await ava.page.click('[data-action="family-switch-go"]');
  await ava.page.waitForSelector('text=Could not switch', { timeout: 10000 });
  await ava.page.click('[data-action="modal-close"]');
  assert.deepEqual(await cfgOf(ava.page), avaCfg, 'a wrong code changes nothing');
  await ava.page.click('[data-action="family-switch"]');
  await ava.page.fill('[data-join-code]', parentCode);
  await ava.page.click('[data-action="family-switch-go"]');
  await ava.page.waitForSelector('text=A parent joins from a device that is not in a family', { timeout: 10000 });
  await ava.page.click('[data-action="modal-close"]');
  assert.deepEqual(await cfgOf(ava.page), avaCfg, 'a parent code changes nothing');
  // still joined and syncing as Ava's tablet
  await mom.page.evaluate((day) => { window.kidQuest.state.log[day].kid_ava.note = 'still here'; window.kidQuest.save(); }, today);
  await until('mom’s note on Ava’s tablet', async () => (await stateOf(ava.page)).log[today]?.kid_ava?.note === 'still here');
  assert.equal((await stateOf(ava.page)).kids.length, 1);
  log('✓ a wrong code or a parent code leaves the tablet joined as before');

  await openSettings(mom.page, '1234');
  const switchCode = await getCode(mom.page, 'shared');
  await ava.page.click('[data-action="family-switch"]');
  await ava.page.fill('[data-join-code]', switchCode);
  await Promise.all([ava.page.waitForEvent('load', { timeout: 20000 }), ava.page.click('[data-action="family-switch-go"]')]);
  assert.deepEqual(await cfgOf(ava.page), { familyId: momCfg.familyId, role: 'shared', kidId: null, email: null });
  await until('every kid on the switched tablet', async () => {
    const s = await stateOf(ava.page);
    return ['kid_ava', 'kid_ben'].every((id) => s.kids.some((k) => k.id === id)) && s.log[today]?.kid_ben?.tasks.ben_fish?.status === 'done';
  });
  await ava.page.waitForSelector('[data-action="open-kid"][data-id="kid_ben"]', { timeout: 10000 });
  assert.equal(await ava.page.evaluate(() => localStorage.getItem('kidquest.cloud.buddies')), null, 'the one-kid buddies cache is gone');
  const switched = (await serverDocs(`families/${momCfg.familyId}/members`)).documents;
  assert.equal(switched.length, membersBefore, 'the tablet’s member document was replaced, not added');
  assert.equal(switched.filter((m) => m.fields.shared?.booleanValue === true).length, 2);
  assert.equal((await ava.page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.v1')))).settings.pinHash, pinHash('1111'), 'the tablet’s own copy untouched');
  // the switched tablet still syncs: a chore Ben ticks there reaches mom
  await mom.page.evaluate(() => {
    window.kidQuest.state.kids.find((k) => k.id === 'kid_ben').tasks.push({ id: 'ben_shoes', name: 'Shoes away', icon: '👟', period: 'morning', days: [0, 1, 2, 3, 4, 5, 6], verify: 'self', minutes: 0 });
    window.kidQuest.save();
  });
  await until('Ben’s new chore on the switched tablet', async () => (await stateOf(ava.page)).kids.find((k) => k.id === 'kid_ben')?.tasks.some((t) => t.id === 'ben_shoes'));
  await openKid(ava.page, '[data-action="open-kid"][data-id="kid_ben"]');
  await doChore(ava.page, 'ben_shoes');
  await until('Ben’s shoes on mom’s phone', async () => (await stateOf(mom.page)).log[today]?.kid_ben?.tasks.ben_shoes?.status === 'done');
  log('✓ a kid’s tablet switches to a shared code and gets every kid');

  // and back: a code for a kid already in the family makes it that kid's tablet again;
  // a code for "a kid whose progress is on that device" is refused (switching uploads nothing)
  await openSettings(mom.page, '1234');
  const newKidCode = await getCode(mom.page, 'kid');
  await mom.page.click('[data-action="family-invite-kid"]');
  await mom.page.click('[data-action="family-invite-for"][data-kid="kid_ava"]');
  const avaCode = (await mom.page.locator('.join-code').textContent({ timeout: 10000 })).trim();
  await mom.page.click('[data-action="modal-close"]');
  await openSettings(ava.page, '1234');
  await ava.page.click('[data-action="family-switch"]');
  await ava.page.fill('[data-join-code]', newKidCode);
  await ava.page.click('[data-action="family-switch-go"]');
  await ava.page.waitForSelector('text=bringing a kid’s progress over', { timeout: 10000 });
  await ava.page.click('[data-action="modal-close"]');
  assert.equal((await cfgOf(ava.page)).role, 'shared', 'a new-kid code changes nothing');
  await ava.page.click('[data-action="family-switch"]');
  await ava.page.fill('[data-join-code]', avaCode);
  await Promise.all([ava.page.waitForEvent('load', { timeout: 20000 }), ava.page.click('[data-action="family-switch-go"]')]);
  assert.deepEqual(await cfgOf(ava.page), { familyId: momCfg.familyId, role: 'kid', kidId: 'kid_ava', email: null });
  await until('only Ava on her tablet again', async () => {
    const s = await stateOf(ava.page);
    return s.kids.length === 1 && s.kids[0].id === 'kid_ava' && s.log[today]?.kid_ava?.note === 'still here';
  });
  const back = (await serverDocs(`families/${momCfg.familyId}/members`)).documents;
  assert.equal(back.length, membersBefore);
  assert.ok(back.some((m) => m.fields.kidId?.stringValue === 'kid_ava' && m.fields.name.stringValue === 'Ava'));
  log('✓ and switches back to Ava’s own code');

  // ---- Ava keeps a living picture on her tablet (as the come-alive camera's "Keep it" does);
  // it goes to the family's cloud on its own, and a fresh tablet for Ava, the station and mom's
  // phone get it from there. An older revision is refused by the rules.
  const picture = (pal) => ({ v: 1, w: 2, h: 1, pal, px: 'EA==', tag: null, snack: null, n: 1, b: { body: `#${pal}` } });
  const keepPicture = (page, doc) => page.evaluate(async ([d, day]) => {
    const { keepArt } = await import('/js/craftalive.js');
    const { loadArt, saveArt } = await import('/js/craftstore.js');
    const { artKept } = await import('/js/craftsync.js');
    const kidOf = () => window.kidQuest.state.kids.find((k) => k.id === 'kid_ava');
    const rev = await keepArt(kidOf, 'oak-fox', d, day, await loadArt('kid_ava', 'oak-fox'), saveArt);
    if (rev) { artKept('kid_ava', 'oak-fox', rev, day); window.kidQuest.save(); }
    return rev;
  }, [doc, today]);
  const heldOn = (page) => page.evaluate(async () => (await import('/js/craftstore.js')).loadArt('kid_ava', 'oak-fox'));
  const artPath = `families/${momCfg.familyId}/art/kid_ava_oak-fox`;
  const serverRev = async () => {
    const r = await fetch(`http://127.0.0.1:8180/v1/projects/demo-kid-quest/databases/(default)/documents/${artPath}`, { headers: { Authorization: 'Bearer owner' } });
    return r.ok ? Number((await r.json()).fields.rev.integerValue) : 0;
  };
  assert.equal(await keepPicture(ava.page, picture('ff0000')), 1);
  await until('Ava’s picture in the cloud', async () => (await serverRev()) === 1);
  const artDoc = (await serverDocs(artPath)).fields;
  assert.deepEqual(Object.keys(artDoc).sort(), ['b', 'day', 'h', 'kidId', 'n', 'pageId', 'pal', 'px', 'rev', 'snack', 'tag', 'v', 'w']);
  assert.deepEqual([artDoc.kidId.stringValue, artDoc.pageId.stringValue, artDoc.day.stringValue, artDoc.pal.stringValue], ['kid_ava', 'oak-fox', today, 'ff0000']);
  assert.equal((await serverDocs(`families/${momCfg.familyId}/kids/kid_ava`)).fields.craft.mapValue.fields.pages.mapValue.fields['oak-fox'].mapValue.fields.a.integerValue, '1');
  assert.equal(await ava.page.evaluate(async () => (await (await import('/js/craftstore.js')).loadSend()).length), 0, 'nothing left to send');
  await openSettings(mom.page, '1234');
  await mom.page.click('[data-action="family-invite-kid"]');
  await mom.page.click('[data-action="family-invite-for"][data-kid="kid_ava"]');
  const ava2Code = (await mom.page.locator('.join-code').textContent({ timeout: 10000 })).trim();
  await mom.page.click('[data-action="modal-close"]');
  const ava2 = await device('ava2');
  assert.equal(await heldOn(ava2.page), null, 'a fresh tablet holds no pictures');
  await joinWith(ava2.page, ava2Code);
  assert.deepEqual(await cfgOf(ava2.page), { familyId: momCfg.familyId, role: 'kid', kidId: 'kid_ava', email: null });
  await until('Ava’s picture on her new tablet', async () => (await heldOn(ava2.page))?.rev === 1);
  assert.equal((await heldOn(ava2.page)).doc.pal, 'ff0000');
  await until('Ava’s picture on the station', async () => (await heldOn(station.page))?.rev === 1);
  await until('Ava’s picture on mom’s phone', async () => (await heldOn(mom.page))?.rev === 1);
  log('✓ a kept picture reaches the cloud, and a fresh tablet for the same kid gets it back');

  // a new coat on the new tablet follows to the old one; an older revision is refused
  assert.equal(await keepPicture(ava2.page, picture('00ff00')), 2);
  await until('the new coat in the cloud', async () => (await serverRev()) === 2);
  await until('the new coat on Ava’s first tablet', async () => (await heldOn(ava.page))?.rev === 2);
  assert.equal((await heldOn(ava.page)).doc.pal, '00ff00');
  const refusedArt = await ava.page.evaluate(async ([fid]) => {
    const { artUpload } = await import('/js/craftsync.js');
    try { await window.kidQuest.cloud.mod.putArt(fid, 'kid_ava_oak-fox', artUpload('kid_ava', 'oak-fox', 1, '2026-01-01', { v: 1, w: 2, h: 1, pal: 'ff0000', px: 'EA==' })); return 'written'; } catch (err) { return err.code; }
  }, [momCfg.familyId]);
  assert.equal(refusedArt, 'permission-denied');
  assert.equal(await serverRev(), 2, 'the newer picture stays');
  for (let i = errors.length - 1; i >= 0; i -= 1) if (errors[i].startsWith('ava:') && /permission/i.test(errors[i])) errors.splice(i, 1);
  log('✓ a newer coat follows to every device, and an older one is refused');
  await ava2.ctx.close();

  // ---- Ben's own tablet visits Ava's Oak Hollow: her picture comes from the cloud
  await openSettings(mom.page, '1234');
  await mom.page.click('[data-action="family-invite-kid"]');
  await mom.page.click('[data-action="family-invite-for"][data-kid="kid_ben"]');
  const benCode = (await mom.page.locator('.join-code').textContent({ timeout: 10000 })).trim();
  await mom.page.click('[data-action="modal-close"]');
  const benTab = await device('ben');
  await joinWith(benTab.page, benCode);
  assert.deepEqual(await cfgOf(benTab.page), { familyId: momCfg.familyId, role: 'kid', kidId: 'kid_ben', email: null });
  await until('Ava’s pictures’ revisions among Ben’s buddies', () => benTab.page.evaluate(() => JSON.parse(localStorage.getItem('kidquest.cloud.buddies') || '[]').some((b) => b.id === 'kid_ava' && b.craftPages?.['oak-fox'] === 2)));
  await until('Ben on his tablet', async () => (await stateOf(benTab.page)).kids.some((k) => k.id === 'kid_ben'));
  assert.equal(await heldOn(benTab.page), null, 'Ben’s tablet does not follow Ava’s pictures');
  await benTab.page.evaluate(async (d) => {
    // Ben's chores done and checked (visits wait for them), then through the back door
    const s = window.kidQuest.state; const ben = s.kids.find((k) => k.id === 'kid_ben');
    s.log[d] = { ...(s.log[d] || {}), kid_ben: { ...(s.log[d]?.kid_ben || {}), tasks: Object.fromEntries(ben.tasks.filter((t) => t.period !== 'exercise').map((t) => [t.id, { status: 'done', by: 'parent' }])) } };
    window.kidQuest.save();
    const ctx = await import('/js/ctx.js');
    ctx.ui.kidId = 'kid_ben'; ctx.ui.view = 'preserve'; ctx.render();
  }, today);
  await benTab.page.waitForSelector('.pv-visit[data-kid="kid_ava"]', { timeout: 15000 });
  await benTab.page.click('.pv-visit[data-kid="kid_ava"]');
  await until('Ava’s fox on Ben’s tablet', async () => (await heldOn(benTab.page))?.rev === 2);
  assert.equal((await heldOn(benTab.page)).doc.pal, '00ff00');
  await until('the visit settled', () => benTab.page.evaluate(async () => (await import('/js/craftpreserve.js')).preserveState().status === 'here'));
  assert.equal((await benTab.page.locator('.screen.preserve .kid-title b').textContent()).trim(), "🌿 Ava's Oak Hollow");
  log('✓ Ben’s tablet visits Ava’s Oak Hollow and gets her picture');

  // ---- Mom removes Ava's fox in Parents: gone from the cloud, her phone and Ava's tablet
  await openSettings(mom.page, '1234');
  await mom.page.click('[data-action="tab"][data-tab="kids"]');
  await mom.page.click('[data-action="edit-kid"][data-id="kid_ava"]');
  await mom.page.click('.lp-row[data-lp="oak-fox"] [data-action="living-remove"]', { timeout: 15000 });
  await mom.page.click('#modal [data-action="modal-yes"]');
  await until('the fox gone from the cloud', async () => (await serverRev()) === 0);
  await until('the index says removed', async () => {
    const e = (await serverDocs(`families/${momCfg.familyId}/kids/kid_ava`)).fields.craft.mapValue.fields.pages.mapValue.fields['oak-fox'].mapValue.fields;
    return e.a.integerValue === '0' && e.r?.integerValue === '2';
  });
  await until('the fox gone from mom’s phone', async () => (await heldOn(mom.page)) === null);
  await until('the fox gone from Ava’s tablet', async () => (await heldOn(ava.page)) === null);
  await until('the fox gone from the station', async () => (await heldOn(station.page)) === null);
  log('✓ a parent removes a living picture, and Ava’s tablet drops it');
  await benTab.ctx.close();

  // ---- A bad code is refused
  const stranger = await device('stranger', { email: 'x@example.com' });
  await stranger.page.click('[data-action="family-join"]');
  await stranger.page.fill('[data-join-code]', 'PAAAA-BBBB');
  await stranger.page.click('[data-action="family-join-go"]');
  await stranger.page.waitForSelector('text=Could not join', { timeout: 10000 });
  assert.equal(await stranger.page.evaluate(() => localStorage.getItem('kidquest.cloud')), null);
  log('✓ wrong code refused');

  // ---- A Google account that isn't on the allowed list can't start a family
  await stranger.page.click('[data-action="modal-close"]');
  await stranger.page.click('[data-action="setup-pin"]');
  await typePin(stranger.page, '5555');
  await typePin(stranger.page, '5555');
  await stranger.page.click('[data-action="tab"][data-tab="settings"]');
  await stranger.page.click('[data-action="family-create"]');
  await stranger.page.click('[data-action="modal-yes"]', { timeout: 10000 });
  await stranger.page.waitForSelector('text=can’t start a family', { timeout: 10000 });
  assert.equal(await stranger.page.evaluate(() => localStorage.getItem('kidquest.cloud')), null);
  const refused = errors.findIndex((e) => e.startsWith('stranger:') && /permission/i.test(e));
  if (refused >= 0) errors.splice(refused, 1);
  log('✓ stranger cannot start a family');

  const real = errors.filter((e) => !/offline|network|unavailable/i.test(e));
  assert.deepEqual(real, [], 'no page errors');
  console.log('e2e sync test passed');
} finally {
  await browser.close();
  site.close();
}
