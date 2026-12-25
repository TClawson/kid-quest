// Offline support, and one whole version of the app at a time.
//
// The deploy (scripts/stamp-sw.mjs) names the cache after the commit and lists every file's
// checksum in SUMS. So a published version:
// - is kept whole before it is used: every file is fetched and checked while the open page plays on
//   (files that didn't change are taken from the version before). If the network drops, or the
//   site hands out a mix of two versions while it is being updated, it isn't used, and the next
//   look for a new version carries on where this one stopped.
// - is then served from the tablet, not the network. Until 2026-12-24 every opening asked the
//   network for each of the app's 300 files: a white screen on slow Wi-Fi, and a page that could
//   not start at all if it got half of an old version and half of a new one.
// - waits until the open page says it may take over (js/newversion.js), so a page that is open
//   always gets its own version's files.
// Without the deploy (local development, tests) files come from the network first, as they are.
const CACHE = 'kidquest-dev';
const SUMS = {};
const PUBLISHED = CACHE !== 'kidquest-dev';
// One file per line, so PRs that add files don't clash. test/shell.test.js
// checks every file here exists and every app file is here.
const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'css/moves.css',
  'css/pixel.css',
  'css/village.css',
  'css/house.css',
  'css/garden.css',
  'css/charts.css',
  'css/music.css',
  'css/little.css',
  'css/today.css',
  'css/hud.css',
  'fonts/jersey-10-latin-400-normal.woff2',
  'js/onecopy.js',
  'js/newversion.js',
  'js/diary.js',
  'js/backkey.js',
  'js/app.js',
  'js/ctx.js',
  'js/timer-ui.js',
  'js/sync-ui.js',
  'js/celebrate.js',
  'js/play-ui.js',
  'js/slopes.js',
  'js/releases.js',
  'js/bike.js',
  'js/trickbook-ui.js',
  'js/sledding.js',
  'js/finds.js',
  'js/findart.js',
  'js/findsbook-ui.js',
  'js/dig.js',
  'js/digsite.js',
  'js/digfinds.js',
  'js/digart.js',
  'js/digbook-ui.js',
  'js/dinoprints.js',
  'js/logic.js',
  'js/fx.js',
  'js/nfctest.js',
  'js/nfc.js',
  'js/usbreader.js',
  'js/reader.js',
  'js/station.js',
  'js/stationrules.js',
  'js/stationscenes.js',
  'js/avatar.js',
  'js/placecards.js',
  'js/placeminis.js',
  'js/items.js',
  'js/maparts.js',
  'js/music.js',
  'js/songs.js',
  'js/maploops.js',
  'js/maplife.js',
  'js/ambient.js',
  'js/upscale.js',
  'js/village.js',
  'js/today.js',
  'js/hud.js',
  'js/iconart.js',
  'js/villageart.js',
  'js/villagemaps.js',
  'js/villageprops.js',
  'js/villagebloom.js',
  'js/bloomart.js',
  'js/bloomspots.js',
  'js/bloomhints.js',
  'js/seasonhints.js',
  'js/seasonlife.js',
  'js/meadowart.js',
  'js/oakart.js',
  'js/sunsetart.js',
  'js/wreckart.js',
  'js/oceanart.js',
  'js/galleonart.js',
  'js/spaceart.js',
  'js/caveart.js',
  'js/castleart.js',
  'js/gateart.js',
  'js/volcanoart.js',
  'js/stoneart.js',
  'js/rainforestart.js',
  'js/fjordart.js',
  'js/walkgrid.js',
  'js/wreck.js', 'js/oldman.js', 'js/oldmanart.js',
  'js/isles.js',
  'js/keysart.js',
  'js/keyslife.js',
  'js/piratelife.js',
  'js/piratehoard.js',
  'js/piratesprites.js',
  'js/pirateart.js',
  'js/keyssprites.js',
  'js/buoyart.js',
  'js/bellart.js',
  'js/showsea.js',
  'js/krakenart.js',
  'js/krakenshow.js',
  'js/westart.js',
  'js/westsprites.js',
  'js/westlife.js',
  'js/zionart.js',
  'js/zionsprites.js',
  'js/zionbones.js',
  'js/zionlife.js',
  'js/fjordlife.js',
  'js/meadowlife.js',
  'js/sealife.js',
  'js/castlelife.js',
  'js/jungleart.js',
  'js/spacelife.js',
  'js/galaxylife.js',
  'js/volcanolife.js',
  'js/rainbowlife.js',
  'js/lighthouseart.js',
  'js/archart.js',
  'js/giantart.js',
  'js/kapokart.js',
  'js/rainbowart.js',
  'js/goldpotart.js',
  'js/galaxyart.js',
  'js/starwhaleart.js',
  'js/house.js',
  'js/roomwalk.js',
  'js/musichouse.js',
  'js/little.js',
  'js/littleart.js',
  'js/littlerules.js',
  'js/littlescenes.js',
  'js/musicart.js',
  'js/musicrules.js',
  'js/sheetmusic.js',
  'js/songbook.js',
  'js/studiorules.js',
  'js/studio-store.js',
  'js/studio.js',
  'js/studio-audio.js',
  'js/mic.js',
  'js/testrec.js',
  'js/studiokit.js',
  'js/remix.js',
  'js/listener.js',
  'js/listener-worker.js',
  'js/hearnotes.js',
  'js/tunerules.js',
  'js/notolab.js',
  'js/composerules.js',
  'js/composedesk.js',
  'js/composesynth.js',
  'js/composesheet.js',
  'js/composestudio.js',
  'js/mixsound.js',
  'js/turntable.js',
  'js/notomatic.js',
  'js/arrange.js',
  'js/arrangements.js',
  'js/carols.js',
  'js/concert.js',
  'js/longpieces.js',
  'js/houseart.js',
  'js/xmas.js',
  'js/xmasart.js',
  'js/xmasbook.js',
  'js/xmasgifts.js',
  'js/xmas-ui.js',
  'js/tankart.js',
  'js/houserules.js',
  'js/choresets.js',
  'js/planrules.js',
  'js/charts.js',
  'js/chartart.js',
  'js/gardenrules.js',
  'js/gardenart.js',
  'js/villageplot.js',
  'js/garden.js',
  'js/seasons.js',
  'js/seasonfx.js',
  'js/nightfx.js',
  'js/xmaskit.js',
  'js/xmaslights.js',
  'js/adventart.js',
  'js/santaart.js',
  'js/xmasvillage.js',
  'js/advent.js',
  'js/advent-ui.js',
  'js/santanotes.js',
  'js/familygarden.js',
  'js/furniture.js',
  'js/leaderboard.js',
  'js/pixelkit.js',
  'js/treasure.js',
  'js/treasure-art.js',
  'js/mapshow.js',
  'js/linger.js',
  'js/showart.js',
  'js/landmarks.js',
  'js/store.js',
  'js/visits.js',
  'js/practice.js',
  'js/listen.js',
  'js/onsets.js',
  'js/listen-tap.js',
  'js/hear.js',
  'js/beat.js',
  'js/behind.js',
  'js/rig.js',
  'js/live.js',
  'js/idlesleep.js',
  'js/play.js',
  'js/tagfun.js',
  'js/hockey.js',
  'js/fishing.js',
  'js/lakeart.js',
  'js/lakekit.js',
  'js/lakelooks.js',
  'js/pirateshapes.js',
  'js/phototrain.js',
  'js/critters.js',
  'js/critterart.js',
  'js/album.js',
  'js/albumview.js',
  'js/prints.js',
  'js/printsview.js',
  'js/photoreq.js',
  'js/fishart.js',
  'js/football.js',
  'js/fieldlooks.js',
  'js/deckroll.js',
  'js/propart.js',
  'js/fieldart.js',
  'js/fieldground.js',
  'js/hillart.js',
  'js/trainart.js',
  'js/mapplay.js',
  'js/fans.js',
  'js/fansbook-ui.js',
  'js/skirace.js',
  'js/skislope.js',
  'js/skirules.js',
  'js/skiart.js',
  'js/skihills.js',
  'js/skihills2.js',
  'js/skihills3.js',
  'js/skibacks.js',
  'js/skiworn.js',
  'js/skiview.js',
  'js/skihud.js',
  'js/chasers.js',
  'js/chaserart.js',
  'js/chaserbacks.js',
  'js/skichase.js',
  'js/skicourses.js',
  'js/skibook.js',
  'js/skibook-ui.js',
  'js/playground.js',
  'js/cloud.js',
  'js/firebase-config.js',
  'js/vendor/firebase.js',
  'js/vendor/abcjs.js',
  'js/composer.js',
  'js/printsheets.js',
  'js/fishbook.js',
  'js/fishfacts.js',
  'js/grants.js',
  'js/meter.js',
  'js/pathkit.js',
  'js/craftpage.js',
  'js/craftpages.js',
  'js/reefpages.js',
  'js/pagescan.js',
  'js/craftrig.js',
  'js/crafttest.js',
  'css/craft.css',
  'css/battle.css',
  'js/craftart.js',
  'js/crafthouse.js',
  'js/craftguides.js',
  'js/guidekit.js',
  'js/sketchfox.js',
  'js/ropekit.js',
  'js/knots.js',
  'js/tablegames.js',
  'js/battlerules.js',
  'js/hexmap.js',
  'js/hexart.js',
  'js/battlemap.js',
  'js/skirmishai.js',
  'js/starboard.js',
  'js/starboardai.js',
  'js/starboardview.js',
  'js/battleart.js',
  'js/battle.js',
  'js/paintguides.js',
  'js/craftrules.js',
  'js/craftmats.js',
  'js/chorefinds.js',
  'js/craftrecipes.js',
  'js/craftbench.js',
  'js/craftrack.js',
  'js/craftcam.js',
  'js/craftshow.js',
  'js/craftlive.js',
  'js/craftswim.js',
  'js/craftstore.js',
  'js/craftalive.js',
  'js/craftsync.js',
  'js/craftlens.js',
  'js/craftpreserve.js',
  'js/preserveart.js',
  'js/preservedecor.js',
  'js/preservestrip.js',
  'js/preservevisitor.js',
  'js/preservevisit.js',
  'js/preservelife.js',
  'js/preserveplay.js',
  'js/preservehome.js',
  'js/preserveview.js',
  'js/preservekit.js',
  'js/cove.js',
  'js/coveart.js',
  'js/coverules.js',
  'js/craftparent.js',
  'manifest.webmanifest',
  'icons/favicon-48.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/places/bg-meadow.png',
  'icons/places/bg-sunset.png',
  'icons/places/bg-ocean.png',
  'icons/places/bg-space.png',
  'icons/places/bg-castle.png',
  'icons/places/bg-volcano.png',
  'icons/places/bg-rainforest.png',
  'icons/places/bg-fjord.png',
  'icons/places/bg-west.png',
  'icons/places/bg-zion.png',
  'icons/places/bg-pirate.png',
  'icons/places/bg-keys.png',
  'icons/places/bg-rainbow.png',
  'icons/places/bg-galaxy.png',
  'icons/workshop/rangers.png',
  'icons/workshop/ember.png',
  'icons/workshop/tide.png',
  'icons/workshop/wild.png',
  'icons/workshop/castle.png',
];

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sumOf = async (body) => hex(await crypto.subtle.digest('SHA-256', body));

/** One file into this version's cache: kept from before if it hasn't changed, else fetched. */
async function keep(cache, before, file) {
  const sum = SUMS[file];
  if (sum) {
    for (const c of [cache, ...before]) {
      const had = await c.match(file);
      if (had && await sumOf(await had.clone().arrayBuffer()) === sum) {
        if (c !== cache) await cache.put(file, had);
        return;
      }
    }
  }
  // cache: 'reload' skips the browser's HTTP cache, so a new version never stores old files. A
  // file that isn't this version's may be an old copy on the way here: a new address gets past it.
  const tries = sum ? [file, `${file}?v=${sum.slice(0, 12)}`] : [file];
  for (const url of tries) {
    const res = await fetch(new Request(url, { cache: 'reload' }));
    if (!res.ok) continue;
    const body = await res.arrayBuffer();
    if (sum && await sumOf(body) !== sum) continue;
    await cache.put(file, new Response(body, { headers: { 'content-type': res.headers.get('content-type') || 'application/octet-stream' } }));
    return;
  }
  throw new Error(`${file} did not come whole`);
}

async function install() {
  const names = await caches.keys();
  const cache = await caches.open(CACHE);
  const before = await Promise.all(names.filter((k) => k !== CACHE).map((k) => caches.open(k)));
  const todo = [...SHELL];
  await Promise.all(Array.from({ length: 8 }, async () => { while (todo.length) await keep(cache, before, todo.shift()); }));
  // a page from before this (its caches were named kid-quest-...) doesn't know to let it in
  if (names.some((k) => k.startsWith('kid-quest-'))) await self.skipWaiting();
}

self.addEventListener('install', (e) => e.waitUntil(install()));

// the open page (js/newversion.js, or index.html when the app can't start) lets this version in
self.addEventListener('message', (e) => { if (e.data === 'take over') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const pageFile = (req) => (req.mode === 'navigate' && ['', 'index.html'].includes(new URL(req.url).href.split(/[?#]/)[0].slice(self.registration.scope.length)) ? 'index.html' : null);

/** The network's copy (checked with the server, not the browser's HTTP cache), else the kept one. */
async function newest(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.status === 200) cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch {
    return await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('index.html')) || Response.error();
  }
}

/** This version's own copy; what isn't part of the app (the printed sheets) comes from the network. */
async function own(req) {
  const cache = await caches.open(CACHE);
  return await cache.match(pageFile(req) || req, { ignoreSearch: true }) || newest(req);
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(PUBLISHED ? own(e.request) : newest(e.request));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
