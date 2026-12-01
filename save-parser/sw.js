/* Save Parser — service worker
 * Strategy
 *   navigation (the page itself) : network-first, cache fallback  -> updates arrive online, app opens offline
 *   same-origin assets           : cache-first with background refresh
 *   anything cross-origin        : untouched (this app needs no network)
 * The cache version is derived from the build stamp inside index.html, so bumping the build
 * retires the old cache on the next update.
 */
var VERSION = '2026-10-19h';                       // kept in sync by the build, see cacheVersion()
var CACHE = 'save-parser-' + VERSION;
var SHELL = ['./', './index.html', './manifest.webmanifest'];

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    // remember the build stamp so a later deploy can detect that it is newer
    try { VERSION = await cacheVersion(); CACHE = 'save-parser-' + VERSION; } catch (err) {}
    var c = await caches.open(CACHE);
    await c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    // First install: activate immediately so the app works offline from now on.
    // An update: stay in "waiting" and let the page ask the user to reload, so an
    // open tab is never swapped to a different build mid-session.
    if (!self.registration || !self.registration.active) self.skipWaiting();
  })());
});

/* read the build id out of the freshly fetched index.html */
async function cacheVersion() {
  var res = await fetch('./index.html', { cache: 'reload' });
  if (!res.ok) throw new Error('index fetch failed');
  var html = await res.clone().text();
  var c = await caches.open(CACHE);
  await c.put('./index.html', res.clone());
  var m = /build\s+([0-9A-Za-z.\-]+)/.exec(html);
  return (m ? m[1] : 'dev').replace(/[^0-9A-Za-z.\-]/g, '');
}

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) {
      return k.indexOf('save-parser-') === 0 && k !== CACHE;
    }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type === 'SKIP_WAITING') self.skipWaiting();
  if (d.type === 'VERSION' && e.ports && e.ports[0]) e.ports[0].postMessage({ version: VERSION, cache: CACHE });
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;         // no third-party anything

  // the page: try the network so updates land, fall back to the cached shell offline
  if (req.mode === 'navigate') {
    e.respondWith((async function () {
      try {
        var fresh = await fetch(req);
        var c = await caches.open(CACHE);
        c.put('./index.html', fresh.clone());
        return fresh;
      } catch (err) {
        var c2 = await caches.open(CACHE);
        return (await c2.match('./index.html')) || (await c2.match('./')) ||
          new Response('<h1>Offline</h1><p>The save parser has not been cached yet. Open it once while online.</p>',
            { headers: { 'content-type': 'text/html' } });
      }
    })());
    return;
  }

  // assets: cache first, refresh in the background
  e.respondWith((async function () {
    var c = await caches.open(CACHE);
    var hit = await c.match(req, { ignoreSearch: true });
    if (hit) {
      fetch(req).then(function (r) { if (r && r.ok) c.put(req, r.clone()); }).catch(function () {});
      return hit;
    }
    try {
      var res = await fetch(req);
      if (res && res.ok) c.put(req, res.clone());
      return res;
    } catch (err) {
      return new Response('offline', { status: 503 });
    }
  })());
});
