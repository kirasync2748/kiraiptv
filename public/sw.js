/*
 * KiraIPTV service worker.
 *
 * Strategy:
 *  - Navigations: network-first, falling back to the last cached page and then
 *    to a self-contained offline screen.
 *  - Immutable build assets and icons: cache-first.
 *  - Channel logos and images: stale-while-revalidate with a bounded cache.
 *  - /api/* (including the stream proxy and live verifier): never cached.
 */
const VERSION = "v1.0.0";
const STATIC_CACHE = `kira-static-${VERSION}`;
const PAGE_CACHE = `kira-pages-${VERSION}`;
const IMAGE_CACHE = `kira-images-${VERSION}`;
const MAX_IMAGES = 500;

const OFFLINE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>KiraIPTV — Offline</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: radial-gradient(60% 50% at 20% 0%, rgba(255,77,141,.18), transparent 70%), #0d0709;
    color: #fdf6f8; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; padding: 24px; }
  main { max-width: 380px; text-align: center; }
  .mark { width: 44px; height: 44px; margin: 0 auto 18px; border-radius: 13px;
    background: linear-gradient(120deg, #c0350c, #c8145c 52%, #a3125c); }
  h1 { font-size: 1.15rem; margin: 0 0 8px; }
  p { margin: 0 0 20px; color: #c3aeb5; font-size: .9rem; line-height: 1.55; }
  button { padding: 11px 20px; border: 0; border-radius: 999px; cursor: pointer;
    background: linear-gradient(120deg, #c0350c, #c8145c 52%, #a3125c);
    color: #fff; font-size: .85rem; font-weight: 600; }
</style></head>
<body><main>
  <div class="mark" aria-hidden="true"></div>
  <h1>You are offline</h1>
  <p>KiraIPTV needs a connection to reach the live channel catalog. Reconnect and try again.</p>
  <button type="button" onclick="location.reload()">Retry</button>
</main></body></html>`;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE, IMAGE_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("kira-") && !keep.has(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  await Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
}

async function networkFirst(request) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic") {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(OFFLINE_HTML, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) {
        cache.put(request, response.clone());
        void trimCache(IMAGE_CACHE, MAX_IMAGES);
      }
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (/\.(?:png|jpe?g|webp|avif|svg|gif|woff2?)$/i.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
