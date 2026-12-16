const CACHE = 'echo-shift-release-v5';
const SHELL = ['/', '/app.js?v=4', '/engine.mjs', '/levels.mjs', '/progress.mjs',
  '/styles.css?v=4', '/motion.css?v=4', '/manifest.webmanifest', '/icon.svg',
  '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];

// Keep an active game on one release. A new worker waits until its tabs close.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(SHELL.map(path => new Request(path, {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('echo-shift-release-') && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const page = request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname);
  const path = page ? '/' : url.pathname + url.search;
  if (!SHELL.includes(path)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(path)).then(hit => hit || fetch(request)));
});
