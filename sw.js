const CACHE_NAME = "solomud-radio-shell-v12";
const SHELL_FILES = ["./", "./manifest.webmanifest", "./icons/radio.svg"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(SHELL_FILES);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("solomud-radio-shell-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Keep streams, APKs, and the current station report out of the shell cache.
  if (url.pathname === "/api/stream" || url.pathname.endsWith(".apk") || url.pathname.endsWith("/station-status.json")) {
    event.respondWith(fetch(request));
    return;
  }

  // Network First for refreshed assets; await cache writes and fall back only when offline.
  if (url.pathname.endsWith("/quality-refresh.css") || url.pathname.endsWith("/quality-refresh.js")) {
    event.respondWith((async () => {
      try {
        const response = await fetch(new Request(request, { cache: "no-store" }));
        if (response.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          } catch (cacheError) {
            console.warn("Could not cache quality-refresh asset:", cacheError);
          }
        }
        return response;
      } catch (networkError) {
        const cached = await caches.match(request);
        if (cached) return cached;
        throw networkError;
      }
    })());
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(new Request(request, { cache: "no-store" })).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put("./", copy));
      return response;
    }).catch(() => caches.match("./")));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  })));
});
