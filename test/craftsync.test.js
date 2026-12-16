// The Craft House's living pictures in the family's cloud (js/craftsync.js): the document a kept
// picture is sent as and read back from, what a device fetches given the kids' page index and what
// it holds, and the to-send list (js/craftstore.js loadSend / saveSend, memory fallback here); a
// picture a parent removed leaving every device, and a visit fetching a sibling's pictures.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { artId, artUpload, artFromCloud, artToFetch, artToDrop, followed, queued, unqueued, ART_FIELDS, artKept, followArt, startArtSync, visitArt, removeArt } from '../js/craftsync.js';
import { loadSend, saveSend, saveArt, loadArt } from '../js/craftstore.js';
import { artDoc } from '../js/craftalive.js';

const doc = { v: 1, w: 128, h: 118, pal: 'e07b28d0651c', px: 'AAAA', tag: 'BBBB', snack: { w: 32, h: 32, pal: 'ff0000', px: 'CC' }, n: 3, b: { body: '#e07b28' } };
const kid = (id, pages) => ({ id, name: id, craft: { pages } });

test('a picture is sent as one document named for its kid and page', () => {
  assert.equal(artId('kid_ava', 'oak-fox'), 'kid_ava_oak-fox');
  const up = artUpload('kid_ava', 'oak-fox', 3, '2026-12-16', doc);
  assert.deepEqual(up, { kidId: 'kid_ava', pageId: 'oak-fox', rev: 3, day: '2026-12-16', ...doc });
  assert.deepEqual(Object.keys(up).sort(), ['kidId', 'pageId', 'rev', 'day', ...ART_FIELDS].sort(), 'only the art doc\'s own fields');
});

test('a doc\'s own fields cannot overwrite who, which or which revision, and strays stay behind', () => {
  const up = artUpload('kid_ava', 'oak-fox', 3, '2026-12-16', { ...doc, kidId: 'kid_ben', rev: 99, name: 'Ava', n: undefined });
  assert.equal(up.kidId, 'kid_ava');
  assert.equal(up.rev, 3);
  assert.equal('name' in up, false);
  assert.equal('n' in up, false, 'undefined left out (Firestore refuses it)');
});

test('the fields an art doc really has are the ones sent', () => {
  // artDoc: pagescan.js pack (v, w, h, pal, px, tag, snack) plus n and b
  const scan = { n: 2, lookA: { w: 2, h: 1, pal: ['#ff0000'], px: new Uint8Array([1, 0]) }, lookB: { colors: { body: '#ff0000' } }, name: null, snack: null };
  assert.deepEqual(Object.keys(artDoc(scan)).sort(), [...ART_FIELDS].sort());
});

test('a document from the cloud comes back as the picture it was', () => {
  const up = artUpload('kid_ava', 'oak-fox', 3, '2026-12-16', doc);
  assert.deepEqual(artFromCloud(up, 'kid_ava', 'oak-fox'), { rev: 3, doc });
  assert.equal(artFromCloud(null, 'kid_ava', 'oak-fox'), null);
  assert.equal(artFromCloud(up, 'kid_ben', 'oak-fox'), null, 'another kid\'s');
  assert.equal(artFromCloud(up, 'kid_ava', 'oak-owl'), null, 'another page\'s');
  for (const bad of [{ rev: 0 }, { rev: 1.5 }, { rev: '3' }, { px: 7 }, { pal: null }, { w: '128' }]) assert.equal(artFromCloud({ ...up, ...bad }, 'kid_ava', 'oak-fox'), null, JSON.stringify(bad));
});

test('a device fetches the pages alive at a revision it does not hold', () => {
  const kids = [kid('kid_ava', { 'oak-fox': { a: 3 }, 'oak-owl': { a: 1 }, 'oak-frog': { f: '2026-12-01' }, 'oak-den': { a: 2 }, 'oak-x': { a: 0 } }), kid('kid_ben', { 'oak-fox': { a: 1 } }), { id: 'kid_cy', name: 'Cy' }];
  const held = { 'kid_ava|oak-fox': { rev: 2 }, 'kid_ava|oak-owl': { rev: 1 }, 'kid_ava|oak-den': null };   // Ben's fox: not looked for yet
  assert.deepEqual(artToFetch(kids, (k, p) => held[`${k}|${p}`]), [
    { kidId: 'kid_ava', pageId: 'oak-fox', rev: 3 },   // holds an older one
    { kidId: 'kid_ava', pageId: 'oak-den', rev: 2 },   // holds none
  ], 'not the owl (held), the frog (not alive), nor Ben\'s fox (not looked for yet)');
  assert.deepEqual(artToFetch(kids, () => ({ rev: 9 })), [], 'a newer held picture is never fetched over');
  assert.deepEqual(artToFetch([], () => null), []);
});

test('a kid\'s device follows only its own kid; a parent\'s phone and the shared screen every kid', () => {
  const kids = [kid('kid_ava', {}), kid('kid_ben', {})];
  assert.deepEqual(followed(kids, { role: 'kid', kidId: 'kid_ben' }).map((k) => k.id), ['kid_ben']);
  assert.deepEqual(followed(kids, { role: 'parent' }).map((k) => k.id), ['kid_ava', 'kid_ben']);
  assert.deepEqual(followed(kids, { role: 'shared' }).map((k) => k.id), ['kid_ava', 'kid_ben']);
});

test('the to-send list keeps the newest picture of each page', () => {
  let list = queued([], { kidId: 'kid_ava', pageId: 'oak-fox', rev: 1, day: '2026-12-14' });
  list = queued(list, { kidId: 'kid_ava', pageId: 'oak-owl', rev: 1, day: '2026-12-14' });
  list = queued(list, { kidId: 'kid_ava', pageId: 'oak-fox', rev: 2, day: '2026-12-15' });
  assert.deepEqual(list, [{ kidId: 'kid_ava', pageId: 'oak-owl', rev: 1, day: '2026-12-14' }, { kidId: 'kid_ava', pageId: 'oak-fox', rev: 2, day: '2026-12-15' }]);
  assert.equal(queued(list, { kidId: 'kid_ava', pageId: 'oak-fox', rev: 1, day: 'x' }), list, 'an older one never replaces a newer one');
  assert.equal(queued(list, { kidId: 'kid_ava', pageId: 'oak-fox', rev: 2, day: 'x' }), list, 'nor the same one twice');
  assert.equal(queued(list, { kidId: 'kid_ben', pageId: 'oak-fox', rev: 1 }).length, 3, 'kids kept apart');
});

test('a picture on the server leaves the list, but a newer one waiting stays', () => {
  const list = [{ kidId: 'kid_ava', pageId: 'oak-fox', rev: 3 }, { kidId: 'kid_ava', pageId: 'oak-owl', rev: 1 }];
  assert.deepEqual(unqueued(list, { kidId: 'kid_ava', pageId: 'oak-fox', rev: 3 }), [list[1]]);
  assert.deepEqual(unqueued(list, { kidId: 'kid_ava', pageId: 'oak-fox', rev: 2 }), list, 'an older one sent: rev 3 still waits');
  assert.deepEqual(unqueued(list, { kidId: 'kid_ben', pageId: 'oak-fox', rev: 9 }), list);
});

test('the to-send list is kept on the device, apart from the pictures', async () => {
  assert.deepEqual(await loadSend(), []);
  await saveArt('kid_ava', 'oak-fox', 1, doc);
  await saveSend([{ kidId: 'kid_ava', pageId: 'oak-fox', rev: 1, day: '2026-12-16' }]);
  assert.deepEqual(await loadSend(), [{ kidId: 'kid_ava', pageId: 'oak-fox', rev: 1, day: '2026-12-16' }]);
  assert.deepEqual(await loadArt('kid_ava', 'oak-fox'), { rev: 1, doc }, 'the picture is untouched');
  await saveSend([]);
  assert.deepEqual(await loadSend(), []);
});

test('a device not synced with a family sends and fetches nothing', async () => {
  // ctx.js is never filled here: no cloudCfg, as on a device that never joined a family
  await artKept('kid_ava', 'oak-fox', 1, '2026-12-16');
  assert.deepEqual(await loadSend(), [], 'nothing waits to be sent');
  await followArt({ kids: [kid('kid_ava', { 'oak-owl': { a: 1 } })] });
  startArtSync();
});

test('on a synced device a refused picture waits on the list and goes once the rule lets it', async () => {
  const { provide } = await import('../js/ctx.js');
  const server = new Map();
  let rule = false;   // the art rule not published yet: every read and write refused
  const denied = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  const mod = {
    async putArt(fid, id, data) { if (!rule || (server.get(id)?.rev || 0) >= data.rev) throw denied(); server.set(id, structuredClone(data)); },
    async getArt(fid, id) { if (!rule) throw denied(); return server.get(id) || null; },
  };
  provide({ cloud: { ready: true, mod }, cloudCfg: { familyId: 'fam1', role: 'parent' }, ui: { view: 'home' }, render: () => {} });
  const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };
  const warn = console.warn; console.warn = () => {};
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });   // the redraw and the asking again wait on the clock
  try {
    await saveArt('kid_ben', 'oak-owl', 1, doc);
    await artKept('kid_ben', 'oak-owl', 1, '2026-12-16');
    await settle();
    assert.deepEqual(await loadSend(), [{ kidId: 'kid_ben', pageId: 'oak-owl', rev: 1, day: '2026-12-16' }], 'refused: kept to send later');
    assert.equal(server.size, 0);
    rule = true;
    startArtSync();   // the next start
    await settle();
    assert.deepEqual(await loadSend(), [], 'sent');
    assert.deepEqual(server.get('kid_ben_oak-owl'), artUpload('kid_ben', 'oak-owl', 1, '2026-12-16', doc));
    // the same picture again (a write Firestore queued from before, then this list): refused as not newer, and done
    await saveSend([{ kidId: 'kid_ben', pageId: 'oak-owl', rev: 1, day: '2026-12-16' }]);
    startArtSync();
    await settle();
    assert.deepEqual(await loadSend(), [], 'already there: off the list');

    // following: a newer revision on the server is fetched and kept, never an older one over a newer
    server.set('kid_ben_oak-fox', artUpload('kid_ben', 'oak-fox', 4, '2026-12-16', { ...doc, pal: '00ff00' }));
    await followArt({ kids: [kid('kid_ben', { 'oak-fox': { a: 4 }, 'oak-owl': { a: 1 } })] });
    await settle();
    assert.deepEqual(await loadArt('kid_ben', 'oak-fox'), { rev: 4, doc: { ...doc, pal: '00ff00' } });
    await saveArt('kid_ben', 'oak-frog', 5, doc);
    server.set('kid_ben_oak-frog', artUpload('kid_ben', 'oak-frog', 3, '2026-12-16', { ...doc, pal: '0000ff' }));
    await followArt({ kids: [kid('kid_ben', { 'oak-frog': { a: 6 } })] });
    await settle();
    assert.equal((await loadArt('kid_ben', 'oak-frog')).rev, 5, 'the server\'s older picture does not replace the held newer one');
    // the index's revision arrives on the server a little later: asked for again after a while
    (await import('../js/ctx.js')).setState({ kids: [kid('kid_ben', { 'oak-frog': { a: 6 } })] });
    server.set('kid_ben_oak-frog', artUpload('kid_ben', 'oak-frog', 6, '2026-12-16', { ...doc, pal: '0000ff' }));
    mock.timers.tick(10000);
    await settle();
    assert.equal((await loadArt('kid_ben', 'oak-frog')).rev, 5, 'not yet');
    mock.timers.tick(6000);
    await settle();
    assert.deepEqual(await loadArt('kid_ben', 'oak-frog'), { rev: 6, doc: { ...doc, pal: '0000ff' } });
  } finally {
    console.warn = warn;
    mock.timers.reset();
  }
});

test('a picture a parent removed is dropped where held at that revision or older, never a newer one', () => {
  const held = (map) => (kidId, pageId) => map[`${kidId}|${pageId}`];
  const kids = [kid('kid_ava', { 'oak-fox': { f: 'x', a: 0, r: 3 }, 'oak-owl': { a: 2 }, 'oak-frog': { a: 0, r: 2 }, 'oak-den': { f: 'x' } })];
  assert.deepEqual(artToDrop(kids, held({ 'kid_ava|oak-fox': { rev: 3 }, 'kid_ava|oak-owl': { rev: 2 }, 'kid_ava|oak-frog': { rev: 4 }, 'kid_ava|oak-den': { rev: 1 } })),
    [{ kidId: 'kid_ava', pageId: 'oak-fox', rev: 3 }], 'only the removed fox: the owl is alive, the frog held is newer than the removal, the den was never removed');
  assert.deepEqual(artToDrop(kids, held({ 'kid_ava|oak-fox': { rev: 1 } })), [{ kidId: 'kid_ava', pageId: 'oak-fox', rev: 3 }], 'an older one goes too');
  assert.deepEqual(artToDrop(kids, held({ 'kid_ava|oak-fox': null })), [], 'nothing held');
  assert.deepEqual(artToDrop(kids, held({})), [], 'not looked for yet');
  assert.deepEqual(artToDrop([kid('kid_ava', { 'oak-fox': { a: 4, r: 3 } })], held({ 'kid_ava|oak-fox': { rev: 3 } })), [], 'alive again: nothing to drop');
});

test('followArt drops a removed picture, a visit fetches a sibling\'s in one query, and a parent removes one', async () => {
  const { provide } = await import('../js/ctx.js');
  const server = new Map(); const asked = []; const deleted = [];
  let offline = false;
  const mod = {
    async putArt(fid, id, data) { server.set(id, structuredClone(data)); },
    async getArt(fid, id) { return server.get(id) || null; },
    async listArt(fid, kidId) { asked.push(kidId); if (offline) throw Object.assign(new Error('offline'), { code: 'unavailable' }); return [...server.values()].filter((d) => d.kidId === kidId); },
    async deleteArt(fid, id) { deleted.push(id); server.delete(id); },
  };
  provide({ cloud: { ready: true, mod }, cloudCfg: { familyId: 'fam1', role: 'kid', kidId: 'kid_cal' }, ui: { view: 'home' }, render: () => {} });
  const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };
  const warn = console.warn; console.warn = () => {};
  try {
    // Cal's own fox, removed by a parent at revision 2: dropped from the store and the to-send list
    await saveArt('kid_cal', 'oak-fox', 2, doc);
    await saveSend([{ kidId: 'kid_cal', pageId: 'oak-fox', rev: 2, day: '2026-12-16' }]);
    await saveArt('kid_cal', 'oak-owl', 5, doc);
    await followArt({ kids: [kid('kid_cal', { 'oak-fox': { a: 0, r: 2 }, 'oak-owl': { a: 0, r: 4 } })] });
    await settle();
    assert.equal(await loadArt('kid_cal', 'oak-fox'), null, 'the removed fox leaves this tablet');
    assert.deepEqual(await loadSend(), [], 'and is not sent');
    assert.equal((await loadArt('kid_cal', 'oak-owl')).rev, 5, 'an owl newer than the removed one stays');

    // a visit to Dee: her two pictures in one query, with the day they came alive; the next visit asks nothing
    server.set('kid_dee_oak-frog', artUpload('kid_dee', 'oak-frog', 2, '2026-12-14', doc));
    server.set('kid_dee_oak-den', artUpload('kid_dee', 'oak-den', 1, '2026-12-10', doc));
    const dee = kid('kid_dee', { 'oak-frog': { a: 2 }, 'oak-den': { a: 1 }, 'oak-owl': { f: 'x' } });
    const came = [];
    assert.equal(await visitArt(dee, (id) => came.push(id)), 'here');
    assert.deepEqual(asked, ['kid_dee'], 'one query for the sibling');
    assert.deepEqual(came.sort(), ['oak-den', 'oak-frog']);
    assert.deepEqual(await loadArt('kid_dee', 'oak-frog'), { rev: 2, doc: { ...doc, day: '2026-12-14' } });
    assert.equal(await visitArt(dee), 'here');
    assert.equal(asked.length, 1, 'held now: a second visit is instant');
    // a newer coat not fetchable just now: the visit says so
    offline = true;
    assert.equal(await visitArt(kid('kid_dee', { 'oak-frog': { a: 3 } })), 'failed');

    // a parent removes Dee's den: the cloud document and this device's copy go
    await removeArt('kid_dee', 'oak-den', 1);
    await settle();
    assert.deepEqual(deleted, ['kid_dee_oak-den']);
    assert.equal(server.has('kid_dee_oak-den'), false);
    assert.equal(await loadArt('kid_dee', 'oak-den'), null);
  } finally {
    console.warn = warn;
  }
});
