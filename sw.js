
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'infinity-registration:' + encodeURIComponent(SCOPE.pathname) + ':';
const CACHE = PREFIX + 'c476c4aded37d1cb';
const FILES = ["index.html","theme-init.js","offline.html","offline.css","manifest.webmanifest","Logo/infinity-mark.svg","icons/icon-192.png","icons/icon-512.png","assets/index-CXrINSkD.js","assets/react-vendor-jtFNdMwp.js","assets/rolldown-runtime-Dl_DZoUm.js","assets/geist-cyrillic-ext-wght-normal-DjL33-gN.woff2","assets/geist-cyrillic-wght-normal-BEAKL7Jp.woff2","assets/geist-latin-ext-wght-normal-DC-KSUi6.woff2","assets/geist-latin-wght-normal-BgDaEnEv.woff2","assets/geist-vietnamese-wght-normal-6IgcOCM7.woff2","assets/index-CvF1ivRC.css","assets/kantumruy-pro-khmer-wght-normal-BlBI3kBv.woff2","assets/kantumruy-pro-latin-ext-wght-normal-uJy-Z4q_.woff2","assets/kantumruy-pro-latin-wght-normal-C3EWfIgW.woff2","assets/wght-CBoikx6I.css"].map(path => new URL(path, SCOPE).href);
const ALLOWED = new Set(FILES);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
  // Updates wait until existing tabs close; never reload a form being filled.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
async function navigation(request) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(request, { signal: controller.signal });
    // Pass redirects on, so a moved site never traps visitors in the saved copy.
    if (response.ok || response.type === 'opaqueredirect') return response;
    throw new Error('Navigation unavailable');
  } catch {
    return await caches.match(new URL('index.html', SCOPE).href, { cacheName: CACHE }) || await caches.match(new URL('offline.html', SCOPE).href, { cacheName: CACHE }) || new Response('Offline', { status: 503 });
  } finally { clearTimeout(timeout); }
}
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Never cache or replay registrations, API responses, or third-party content.
  if (request.method !== 'GET' || url.origin !== SCOPE.origin) return;
  if (request.mode === 'navigate' && (url.pathname === SCOPE.pathname || url.pathname === new URL('index.html', SCOPE).pathname)) {
    event.respondWith(navigation(request));
  } else if (ALLOWED.has(url.href)) {
    // Reads must not recreate a retired cache while an older request finishes
    // during activation of a newer worker.
    event.respondWith(caches.match(request, { cacheName: CACHE }).then(cached => cached || fetch(request)));
  }
});
