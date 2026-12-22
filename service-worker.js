"use strict";

const CACHE_NAME = "coach-tarot-v35";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=35",
  "./styles/pages.css?v=35",
  "./app.js?v=35",
  "./src/boot.js?v=35",
  "./src/core/i18n.js?v=35",
  "./src/locales/fr/common.js?v=35",
  "./src/locales/fr/game.js?v=35",
  "./src/core/config.js?v=35",
  "./src/core/cards.js?v=35",
  "./src/content/lessons.js?v=35",
  "./src/content/scenarios.js?v=35",
  "./src/core/rules.js?v=35",
  "./src/core/engine.js?v=35",
  "./src/core/coach.js?v=35",
  "./src/core/drills.js?v=35",
  "./src/locales/fr/content.js?v=35",
  "./src/locales/fr/pages.js?v=35",
  "./src/locales/fr/coach.js?v=35",
  "./src/locales/fr/table.js?v=35",
  "./src/core/storage.js?v=35",
  "./src/core/game.js?v=35",
  "./src/core/match.js?v=35",
  "./src/core/state.js?v=35",
  "./src/core/actions.js?v=35",
  "./src/core/opponents.js?v=35",
  "./src/ui/registry.js?v=35",
  "./src/ui/cards.js?v=35",
  "./src/ui/table.js?v=35",
  "./src/ui/final.js?v=35",
  "./src/ui/compare.js?v=35",
  "./src/ui/sidebar.js?v=35",
  "./src/ui/learning.js?v=35",
  "./src/ui/settings.js?v=35",
  "./src/ui/navigation.js?v=35",
  "./src/ui/home.js?v=35",
  "./src/ui/strategy.js?v=35",
  "./src/ui/events.js?v=35",
  "./src/ui/render.js?v=35",
  "./src/main.js?v=35",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./assets/cards/back.webp",
  "./assets/cards/clubs-c.webp",
  "./assets/cards/clubs-d.webp",
  "./assets/cards/clubs-r.webp",
  "./assets/cards/clubs-v.webp",
  "./assets/cards/diamonds-c.webp",
  "./assets/cards/diamonds-d.webp",
  "./assets/cards/diamonds-r.webp",
  "./assets/cards/diamonds-v.webp",
  "./assets/cards/excuse.webp",
  "./assets/cards/hearts-c.webp",
  "./assets/cards/hearts-d.webp",
  "./assets/cards/hearts-r.webp",
  "./assets/cards/hearts-v.webp",
  "./assets/cards/spades-c.webp",
  "./assets/cards/spades-d.webp",
  "./assets/cards/spades-r.webp",
  "./assets/cards/spades-v.webp",
  "./assets/cards/trump-1.webp",
  "./assets/cards/trump-21.webp",
  "./assets/cards/trump.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(async (response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {})
          );
          return response;
        }
        // Redirects are passed through; error statuses fall back to the cached file when there is one.
        if (response.type === "opaqueredirect") {
          return response;
        }
        return (await caches.match(event.request)) || response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) {
          return cached;
        }
        if (event.request.mode === "navigate") {
          return (await caches.match("./index.html")) || Response.error();
        }
        return Response.error();
      })
  );
});
