// Rewind service worker: makes the site installable and keeps saved / recently opened papers readable offline.
const V = "rw-v10";
const PAGES = `${V}-pages`, STATIC = `${V}-static`, SKY = `${V}-sky`;
// the home page scene (sky, grass, the reading student): kept on the device after the first visit so it opens instantly
const SKY_FILES = ["/sky/meadow.js?v=3",
  "/sky/sky-day.avif", "/sky/sky-sunset.avif", "/sky/sky-night.avif", "/sky/meadow-day.webp", "/sky/meadow-sunset.webp", "/sky/meadow-night.webp"];
const SHELL = ["/", "/saved", "/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(Promise.all([
    caches.open(PAGES).then((c) => c.addAll(SHELL)),
    caches.open(SKY).then((c) => c.addAll(SKY_FILES)).catch(() => {}),   // never block install on these
  ]).then(() => self.skipWaiting()));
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
  // sky scene: answer from the device at once, refresh the copy in the background (stale-while-revalidate)
  if (url.pathname.startsWith("/sky/")) {
    e.respondWith(caches.open(SKY).then(async (c) => {
      const hit = await c.match(req, { ignoreSearch: true });
      const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
      if (hit) { e.waitUntil(net); return hit; }
      return net;
    }));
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

// Phone notifications about a student's uploads (sent by /api/push/send). Short: what happened + which paper.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Rewind", body: e.data ? e.data.text() : "" }; }
  const actions = d.lb ? [{ action: "lb", title: "Check leaderboard" }, ...(d.paper ? [{ action: "paper", title: "View paper" }] : [])] : [];
  e.waitUntil(self.registration.showNotification(d.title || "Rewind", {
    body: d.body || "", tag: d.tag, badge: "/icons/badge-96.png", // no large icon: the phone already shows Rewind's icon on the left
    data: { url: d.url || "/", paper: d.paper || null, aid: d.aid || null }, actions,
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  const path = e.action === "lb" ? "/leaderboard" : e.action === "paper" && d.paper ? `/paper/${d.paper}` : d.url || "/";
  const url = new URL(path, self.location.origin).href;
  if (d.aid) fetch("/api/push/click", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aid: d.aid }), keepalive: true }).catch(() => {});
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    const open = cs.find((c) => new URL(c.url).origin === self.location.origin);
    if (open) return open.focus().then(() => open.navigate(url)).catch(() => self.clients.openWindow(url));
    return self.clients.openWindow(url);
  }));
});
