/* Planet XI app v2.29.0. A new version number makes phones fetch the new game by themselves. */
const CACHE = 'planet-xi-2.29.0', FILES = ["./", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-192.png", "icons/maskable-512.png", "index.html", "js/actors.js", "js/art.js", "js/audio.js", "js/cabin.js", "js/career.js", "js/city.js", "js/coach.js", "js/cup.js", "js/data.js", "js/drive.js", "js/engine.js", "js/fans.js", "js/flick.js", "js/icon.js", "js/input.js", "js/kits.js", "js/law.js", "js/league.js", "js/life.js", "js/lost.js", "js/lostview.js", "js/main.js", "js/pad.js", "js/pens.js", "js/police.js", "js/press.js", "js/scout.js", "js/three.min.js", "js/times.js", "js/town.js", "js/travel.js", "js/view.js", "js/world.js", "manifest.json"];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return; const same = new URL(r.url).origin === location.origin;
  // the game's own files: newest from the internet, the saved copy when offline
  if (same) e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); } return res; }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('./'))));
  // fonts: saved copy first
  else e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); return res; })));
});
