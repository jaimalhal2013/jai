const CACHE_NAME = "jai-pdf-tools-v3";
const BASE_PATH = "/jai";
const HOME_URL = BASE_PATH + "/";
const APP_SHELL = [HOME_URL, BASE_PATH + "/manifest.webmanifest", BASE_PATH + "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("jai-pdf-tools-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && url.pathname.startsWith(BASE_PATH + "/")) {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok && url.pathname === HOME_URL) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(HOME_URL, response.clone());
          }
          return response;
        })
        .catch(async () => (await caches.match(HOME_URL)) || Response.error())
    );
    return;
  }

  const isAppAsset = request.destination === "script" ||
    request.destination === "style" ||
    request.destination === "image" ||
    request.destination === "font" ||
    url.pathname.startsWith(BASE_PATH + "/_next/static/");

  if (!isAppAsset || !url.pathname.startsWith(BASE_PATH + "/")) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then(async (response) => {
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      });
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_URLS" || !Array.isArray(event.data.urls)) return;
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => Promise.all(
      event.data.urls
        .filter((value) => typeof value === "string")
        .map((value) => new URL(value, self.location.origin))
        .filter((url) => url.origin === self.location.origin && url.pathname.startsWith(BASE_PATH + "/_next/static/"))
        .map((url) => cache.add(url.href).catch(() => undefined))
    ))
  );
});
