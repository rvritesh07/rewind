// Rewind service worker: makes the site installable and keeps saved / recently opened papers readable offline.
const V = "rw-v1";
const PAGES = `${V}-pages`, STATIC = `${V}-static`;
const SHELL = ["/", "/saved", "/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(name, max) { const c = await caches.open(name); const ks = await c.keys(); for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]); }

self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;
  // built files never change: cache first
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.open(STATIC).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  // pages: fresh from the network, the saved copy when offline
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok && (url.pathname === "/" || url.pathname === "/saved" || url.pathname.startsWith("/paper/"))) {
          const c = await caches.open(PAGES); c.put(url.pathname, r.clone()); trim(PAGES, 80);
        }
        return r;
      } catch {
        const c = await caches.open(PAGES);
        return (await c.match(url.pathname)) || (await c.match("/offline.html"));
      }
    })());
  }
});

// the app asks us to keep saved papers ready for offline reading
self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type === "cache-pages" && Array.isArray(d.paths)) {
    e.waitUntil(caches.open(PAGES).then((c) => Promise.all(d.paths.slice(0, 60).map((p) => c.match(p).then((hit) => hit || fetch(p, { credentials: "same-origin" }).then((r) => r.ok && c.put(p, r)).catch(() => {}))))));
  }
});
