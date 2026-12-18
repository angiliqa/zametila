const prefix = 'zametila:' + new URL(self.registration.scope).pathname + ':';
const cacheName = prefix + '9';
const assets = [
  './', './index.html', './style.css', './fonts.css', './app.js', './store.js', './diary.js', './ideas.js', './words.js', './drafts.js',
  './diary-store.js', './book-notes.js', './dicks-guide.js', './dicks-lessons.js', './manifest.webmanifest', './assets/still-life.webp', './assets/apple-touch-icon.png',
  './assets/icon-192.png', './assets/icon-512.png', './assets/inter-cyrillic.woff2',
  './assets/inter-latin.woff2', './assets/pt-serif-cyrillic.woff2', './assets/pt-serif-latin.woff2',
  './post-fonts.js', './assets/vela-sans-regular.ttf', './assets/playfair-display.ttf',
  './practice-books.js', './rawling-lessons.js', './draft-import.js'
];
const shell = new Set(assets.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...shell].map(url => new Request(url, {cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    for (const name of names) if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.hash = '';
  if (!shell.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(url.href) || fetch(event.request);
  })());
});
