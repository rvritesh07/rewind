// Rewind service worker: makes the site installable and keeps saved / recently opened papers readable offline.
const V = "rw-v15";
// built files (/_next/static/…) have their content's hash in their names, so they're kept across versions in one cache
// that never resets: a kept page always finds its styles and scripts (a version change once emptied it, and the kept
// home page then showed offline without any styling)
const PAGES = `${V}-pages`, STATIC = "rw-static", SKY = `${V}-sky`;
// paper PDFs: the last papers opened, and the saved ones (kept apart so opening new papers never pushes saved ones out)
const FILES = `${V}-files`, SAVED_FILES = `${V}-saved-files`;
// papers' card pictures: the last 300 shown (~6–12 MB), so cards scrolled back to, reopened or seen offline show at once
const THUMBS = `${V}-thumbs`;
// the articles' pictures and the boards' logos: the last 80 seen, shown again when there's no internet
const PICS = `${V}-pics`;
// the home page scene (sky, grass, the reading student): kept on the device after the first visit so it opens instantly
const SKY_FILES = ["/sky/meadow.js?v=9",
  "/sky/sky-day.avif", "/sky/sky-sunset.avif", "/sky/sky-night.avif", "/sky/meadow-day.webp", "/sky/meadow-sunset.webp", "/sky/meadow-night.webp", "/sky/meadow-day-m.webp", "/sky/meadow-sunset-m.webp", "/sky/meadow-night-m.webp"];
// (phones fetch these again whenever this file changes: last, 30 Dec 2026, the offline page with its doodle)
const SHELL = ["/", "/saved", "/offline.html", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(Promise.all([
    // each page on its own, and never failing the install: one page refused (a slow network, Cloudflare's bot check on
    // a phone's shared address) used to stop the whole update, leaving phones on an old worker for good
    caches.open(PAGES).then((c) => Promise.all(SHELL.map((p) => c.add(p).catch(() => {}))))
      .then(() => Promise.all(["/", "/saved"].map((p) => caches.match(p, { cacheName: PAGES }).then((r) => r && r.text()).then((h) => h && keepAssets(h)).catch(() => {})))),
    caches.open(SKY).then((c) => c.addAll(SKY_FILES)).catch(() => {}),   // never block install on these
    caches.open(STATIC).then((c) => c.add("/pdf.worker.v4.min.js")).catch(() => {}), // the PDF reader needs it offline too
  ]).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith(V) || k === STATIC) continue;
      // an older version's built files move into the lasting cache before it goes
      if (k.endsWith("-static")) { const old = await caches.open(k), st = await caches.open(STATIC); for (const q of await old.keys()) if (!(await st.match(q))) { const r = await old.match(q); if (r) await st.put(q, r); } }
      await caches.delete(k);
    }
    await trim(STATIC, 600); await dropNonPdf(); await self.clients.claim();
  })());
});
// A kept page's styles and scripts, fetched now if they aren't kept yet, so the page looks right offline.
async function keepAssets(html) {
  const st = await caches.open(STATIC);
  // the <script>/<link> tags, and the page's own scripts named only in Next's inline data ("static/chunks/…", no
  // leading /_next/): those were missed, so an offline page loaded without them and showed "Something went wrong"
  const assets = [...new Set((html.match(/(?:\/_next\/)?static\/(?:chunks|css)\/[^"'\\\s<>]+\.(?:js|css)/g) || []).map((a) => "/_next/" + a.replace(/^\/_next\//, "")))].slice(0, 150);
  await Promise.all(assets.map(async (a) => { if (!(await st.match(a))) await fetch(a).then((r) => r.ok && st.put(a, r)).catch(() => {}); }));
}
// Before the fix below, a paper fetched before the visitor's quick check got the check page back and kept it as the
// paper, so that paper showed the check page forever (verify → back to the kept page → verify…). Drop any such copy.
const isPdf = (r) => /pdf/i.test(r.headers.get("content-type") || "");
async function dropNonPdf() {
  for (const n of [FILES, SAVED_FILES]) { const c = await caches.open(n); for (const k of await c.keys()) { const r = await c.match(k); if (r && !isPdf(r)) await c.delete(k); } }
}

// keeps the newest `max`; the app's own pages (SHELL: home, saved, the offline page) are never dropped (they once were,
// after 80 papers, and offline taps then got the browser's "site can't be reached")
async function trim(name, max) {
  const c = await caches.open(name); const ks = (await c.keys()).filter((k) => !SHELL.includes(new URL(k.url).pathname));
  for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]);
}
// the last answer for a page: its kept copy, the offline page, or (if even that is missing) a plain one, never nothing
const OFFLINE_TEXT = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font-family:system-ui;display:grid;place-items:center;min-height:90vh;text-align:center"><div><h1>You\'re offline</h1><p><a href="/saved">Open saved papers</a></p></div>';
async function keptPage(path) {
  const c = await caches.open(PAGES);
  return (await c.match(path)) || (await c.match("/offline.html")) || new Response(OFFLINE_TEXT, { headers: { "content-type": "text/html; charset=utf-8" } });
}

self.addEventListener("fetch", (e) => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (url.pathname === "/api/file" && !req.headers.has("range")) { e.respondWith(paperFile(e, url)); return; }
  if (url.pathname.startsWith("/api/thumb/")) { e.respondWith(cardPicture(e, req)); return; }
  if (/^\/(blog\/[^/]+\.\w+|pic\/.+|logos\/.+)$/.test(url.pathname)) {
    e.respondWith(caches.open(PICS).then((c) => fetch(req).then((r) => { if (r.ok) e.waitUntil(c.put(req, r.clone()).then(() => trim(PICS, 80)).catch(() => {})); return r; }, async () => (await c.match(req)) || Response.error())));
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return;
  // the PDF reader's worker: fresh when online (it must match the reader's version), the kept copy offline
  if (url.pathname === "/pdf.worker.v4.min.js") {
    e.respondWith(caches.open(STATIC).then((c) => fetch(req).then((r) => { if (r.ok) c.put(url.pathname, r.clone()); return r; }).catch(() => c.match(url.pathname))));
    return;
  }
  // built files never change: cache first
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.open(STATIC).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  // sky scene: answer from the device at once, refresh the copy in the background (stale-while-revalidate)
  if (url.pathname.startsWith("/sky/")) {
    e.respondWith(caches.open(SKY).then(async (c) => {
      // a new version of a file (meadow.js?v=9) is fetched, and older versions of it are dropped; an older copy is used
      // only when offline
      const hit = await c.match(req), old = hit ? null : await c.match(req, { ignoreSearch: true });
      const net = fetch(req).then(async (r) => {
        if (r.ok) { for (const k of await c.keys()) if (new URL(k.url).pathname === url.pathname && k.url !== req.url) await c.delete(k); await c.put(req, r.clone()); }
        return r;
      }).catch(() => hit || old);
      if (hit) { e.waitUntil(net); return hit; }
      return net;
    }));
    return;
  }
  // pages: fresh from the network, the saved copy when offline or when the server fails
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        // the server itself failing (not a missing page): the kept copy of this page, else the "back soon" page
        if (r.status >= 500) return keptPage(url.pathname);
        if (r.ok && (url.pathname === "/" || url.pathname === "/saved" || url.pathname.startsWith("/paper/"))) {
          const c = await caches.open(PAGES); c.put(url.pathname, r.clone()); trim(PAGES, 80);
          e.waitUntil(r.clone().text().then(keepAssets).catch(() => {})); // and what it needs to look right offline
        }
        return r;
      } catch { return keptPage(url.pathname); }
    })());
  }
});

// A paper's PDF (/api/file → a short-lived R2 link). A replaced file gets a new path, so a kept copy is answered from
// the device: offline reading, and opening a paper again costs no server call (no D1 read, no download-limit writes).
async function paperFile(e, url) {
  const key = url.pathname + url.search;
  const hit = (await caches.match(key, { cacheName: SAVED_FILES })) || (await caches.match(key, { cacheName: FILES }));
  if (hit && isPdf(hit)) return hit;
  const r = await fetch(key, { credentials: "same-origin" });
  if (r.redirected && new URL(r.url).pathname === "/verify") return Response.redirect(r.url, 302); // sent to the quick check: let the browser go there, keep nothing
  if (!r.ok || !isPdf(r)) return r; // "slow down" page, not found…: as it is, never kept
  const h = { "content-type": r.headers.get("content-type") || "application/pdf" }; const n = r.headers.get("content-length"); if (n) h["content-length"] = n;
  const copy = r.clone();
  e.waitUntil(copy.blob().then((b) => caches.open(FILES).then((c) => c.put(key, new Response(b, { headers: h })))).then(() => trim(FILES, 25)).catch(() => {}));
  return new Response(r.body, { headers: h });
}
// A paper's card picture never changes (a redrawn one gets a new ?v= in its address), so a kept copy answers at once.
// Only real pictures are kept: a paper without one yet still shows its picture as soon as it has one.
async function cardPicture(e, req) {
  const c = await caches.open(THUMBS); const hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req).catch(() => null);
  if (!r) return Response.error(); // offline and never seen: the card shows its typed header
  if (r.ok && r.type === "basic") e.waitUntil(c.put(req, r.clone()).then(() => trim(THUMBS, 300)).catch(() => {}));
  return r;
}
// Saved papers' PDFs, read from their kept pages, plus the page's own scripts and styles (a saved paper may never have
// been opened in this browser). Up to 10 PDFs newly fetched per call (one at a time) so this never runs into the download
// limit; files of papers no longer saved are dropped.
async function keepSavedFiles(paths) {
  const pages = await caches.open(PAGES), files = await caches.open(SAVED_FILES), want = new Set(), assets = new Set(); let fetched = 0;
  for (const p of paths.slice(0, 30)) {
    const page = await pages.match(p); if (!page) continue;
    const html = await page.text();
    for (const a of html.match(/\/_next\/static\/[^"'\\\s<>]+\.(?:js|css)/g) || []) assets.add(a);
    const m = html.match(/\/api\/file\?p=[^"'\\\s<>&]+/); if (!m) continue;
    want.add(m[0]);
    const have = await files.match(m[0]); if (have && isPdf(have)) continue;
    const kept = await caches.match(m[0], { cacheName: FILES }); // opened recently: move it over, no download
    if (kept && isPdf(kept)) { await files.put(m[0], kept); continue; }
    if (fetched >= 10) continue;
    fetched++;
    const r = await fetch(m[0], { credentials: "same-origin" }).catch(() => null);
    if (!r || !r.ok || !isPdf(r)) { fetched = 10; continue; } // offline, slowed down or not checked yet: try again next time
    await files.put(m[0], new Response(await r.blob(), { headers: { "content-type": r.headers.get("content-type") || "application/pdf" } }));
  }
  for (const k of await files.keys()) { const u = new URL(k.url); if (!want.has(u.pathname + u.search)) await files.delete(k); }
  const st = await caches.open(STATIC); // built files never change, so each is fetched once
  await Promise.all([...assets].slice(0, 60).map(async (a) => { if (!(await st.match(a))) await fetch(a).then((r) => r.ok && st.put(a, r)).catch(() => {}); }));
}

// the app asks us to keep saved papers ready for offline reading
self.addEventListener("message", (e) => {
  const d = e.data || {};
  // the app's own scripts this visit loaded (some before this worker was in charge): kept for offline
  if (d.type === "keep-assets" && Array.isArray(d.list)) e.waitUntil(keepAssets(d.list.filter((x) => typeof x === "string").join(" ")).catch(() => {}));
  if (d.type === "cache-pages" && Array.isArray(d.paths)) {
    e.waitUntil(caches.open(PAGES).then((c) => Promise.all(d.paths.slice(0, 60).map((p) => c.match(p).then((hit) => hit || fetch(p, { credentials: "same-origin" }).then((r) => r.ok && c.put(p, r)).catch(() => {})))))
      .then(() => keepSavedFiles(d.paths)).catch(() => {}));
  }
});

// Phone notifications about a student's uploads (sent by /api/push/send). Short: what happened + which paper.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Rewind", body: e.data ? e.data.text() : "" }; }
  const actions = d.lb ? [{ action: "lb", title: "Check leaderboard" }, ...(d.paper ? [{ action: "paper", title: "View paper" }] : [])] : [];
  // the switch-on check (lib/push turnOn): "it arrived" to the open app, next to showing it
  if (d.hello) e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage({ type: "push-hello" }))));
  e.waitUntil(self.registration.showNotification(d.title || "Rewind", {
    body: d.body || "", tag: d.tag, badge: "/icons/badge-96.png", // no large icon: the phone already shows Rewind's icon on the left
    image: d.image || undefined, // an announcement's picture: shown under the text on Android and Windows, left out by iPhones and Macs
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
