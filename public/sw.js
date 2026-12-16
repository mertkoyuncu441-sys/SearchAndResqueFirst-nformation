// Servis çalışanı: çevrimdışı kullanım ve anlık bildirimler.
// - Sayfalar ve sitenin kendi dosyaları önbelleğe alınır; açılan deprem sayfaları ve verileri internet yokken de görülebilir.
// - Harita karoları görüldükçe saklanır (sınırlı sayıda).
const VERSION = 'v10';
const STATIC = `stk-static-${VERSION}`;
const DATA = 'stk-data';
const TILES = 'stk-tiles';
const MAX_TILES = 2500;
const PRECACHE = [
  '/', '/index.html', '/deprem.html', '/rapor.html', '/form.html', '/belgelerim.html', '/bilgi.html', '/ekip.html', '/bildirim.html',
  '/css/app.css', '/js/common.js', '/js/schema.js', '/js/formview.js', '/js/images.js', '/js/pdf.js', '/js/slides.js', '/js/offline.js',
  '/vendor/leaflet.css', '/vendor/leaflet.js', '/vendor/pdfmake.min.js', '/vendor/vfs_fonts.js',
  '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('stk-static-') && k !== STATIC).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const TILE_HOSTS = /(^|\.)tile\.openstreetmap\.org$|opentopomap\.org$|tiles\.macrostrat\.org$/;
async function trimTiles() {
  const c = await caches.open(TILES);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_TILES))) await c.delete(k);
}
async function networkFirst(req, cacheName) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(cacheName)).put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await caches.match(req)) || (req.mode === 'navigate' ? await caches.match(new URL(req.url).pathname, { ignoreSearch: true }) : null);
    if (hit) return hit;
    if (req.mode === 'navigate') return caches.match('/index.html');
    return new Response(JSON.stringify({ error: 'Çevrimdışı: bu veri daha önce kaydedilmemiş' }), { status: 503, headers: { 'content-type': 'application/json' } });
  }
}
async function cacheFirst(req, cacheName) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') { (await caches.open(cacheName)).put(req, res.clone()); if (cacheName === TILES) trimTiles(); }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (TILE_HOSTS.test(url.hostname)) { e.respondWith(cacheFirst(req, TILES)); return; }
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/uploads/')) { e.respondWith(cacheFirst(req, DATA)); return; }
  if (url.pathname.startsWith('/api/') || req.mode === 'navigate' || url.pathname.endsWith('.html')) { e.respondWith(networkFirst(req, DATA)); return; }
  // Sitenin kendi dosyaları: önce ağ (güncel kalsın), yoksa önbellek
  e.respondWith(networkFirst(req, STATIC));
});

// Sayfadan "çevrimdışı için kaydet" isteği: verilen adresleri önbelleğe al
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'cache-urls') return;
  e.waitUntil((async () => {
    const results = await Promise.allSettled(e.data.urls.map(async (u) => {
      const res = await fetch(u, { mode: new URL(u, location.href).origin === location.origin ? 'same-origin' : 'cors' });
      if (!res.ok) throw new Error(res.status);
      await (await caches.open(TILE_HOSTS.test(new URL(u, location.href).hostname) ? TILES : DATA)).put(u, res);
    }));
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    e.source?.postMessage({ type: 'cache-done', ok, total: e.data.urls.length });
  })());
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: 'Yeni deprem', body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Yeni deprem', {
    body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: d.url || '/' }, tag: d.url, renotify: true, requireInteraction: true,
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((ws) => {
    const w = ws.find((x) => new URL(x.url).pathname === new URL(url, location.origin).pathname);
    return w ? w.focus() : self.clients.openWindow(url);
  }));
});
