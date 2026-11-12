// Browser run — controller. Pasted into the signed-in Rewind admin tab. R.open(url) (from a click) opens the official
// site in a second tab, where helper.js is pasted. Then R.discover reads the source's listing pages there and lets the
// server pick out the paper links; R.run brings each PDF into our storage and asks the server to file it with the
// source's rules (published, Inbox, or skipped as already on the site).
(() => {
  const R = (window.__relay = window.__relay || { log: [], done: 0, filed: 0, review: 0, skipped: 0, failed: [], state: "idle" });
  const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
  const token = () => { try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v && (v.access_token || (v.currentSession && v.currentSession.access_token)); } catch { return null; } };
  const api = async (body) => {
    const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || "HTTP " + r.status); return j;
  };
  let n = 0; const waiting = new Map();
  if (!R.listening) {
    R.listening = true;
    window.addEventListener("message", (e) => {
      if (!e.data || !e.data.relay) return;
      if (e.data.ready) { R.siteOrigin = e.origin; R.ready = true; return; }
      const w = waiting.get(e.data.id); if (w && e.origin === R.siteOrigin) { waiting.delete(e.data.id); e.data.ok ? w.res(e.data) : w.rej(new Error(e.data.error)); }
    });
  }
  const ask = (cmd, url, ms = 240000) => new Promise((res, rej) => {
    const id = "r" + ++n; waiting.set(id, { res, rej }); R.win.postMessage({ relay: true, id, cmd, url }, R.siteOrigin);
    setTimeout(() => { if (waiting.delete(id)) rej(new Error("timeout")); }, ms);
  });
  const slug = (s) => String(s || "paper").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "paper";
  R.open = (url) => { R.ready = false; R.win = window.open(url, "rewind_relay"); return !!R.win; };
  R.discover = async (sourceId, urls) => {
    let found = 0, links = 0;
    for (const u of urls) { const p = await ask("page", u); const r = await api({ action: "relay-pages", sourceId, pages: [{ url: p.url || u, html: p.html }] }); found += r.found; links += r.links; }
    return { links, found };
  };
  R.run = async (sourceId, opts = {}) => {
    R.state = "running"; R.stop = false;
    try {
      for (;;) {
        if (R.stop) break;
        const pend = await api({ action: "relay-pending", sourceId, match: opts.match, limit: 10 });
        R.remaining = pend.total; if (!pend.items.length) break;
        let moved = 0;
        for (const it of pend.items) {
          if (R.stop) break;
          R.current = it.name || it.url;
          try {
            const f = await ask("file", it.url, 90000); // the site sometimes stalls on one file; it is tried again on the next pass
            const pre = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token() }, body: JSON.stringify({ path: `auto/relay/${slug(opts.tag || "site")}/${slug(it.name)}-${Math.random().toString(36).slice(2, 8)}.pdf` }) }).then((x) => x.json());
            if (!pre.url) throw new Error("no upload link");
            const put = await fetch(pre.url, { method: "PUT", headers: { "content-type": "application/pdf" }, body: f.buf }); if (!put.ok) throw new Error("upload " + put.status);
            const r = await api({ action: "relay-file", itemId: it.id, path: pre.path });
            R.done++; moved++; if (r.status === "published") R.filed++; else if (r.status === "review") R.review++; else R.skipped++;
            R.log.push(`${r.status}: ${it.name}${r.reason ? " — " + r.reason : ""}`);
          } catch (err) {
            R.failed.push(`${it.name}: ${err.message}`); R.log.push(`failed: ${it.name}: ${err.message}`);
            if (R.failed.length > 15) { R.stop = true; R.log.push("stopped: too many failures"); }
          }
          if (opts.max && R.done >= opts.max) { R.stop = true; break; }
        }
        if (!moved) break; // nothing moved this round: stop instead of looping on the same failures
      }
    } finally { R.state = R.stop ? "stopped" : "finished"; R.current = null; }
    return { done: R.done, filed: R.filed, review: R.review, skipped: R.skipped, failed: R.failed.length };
  };
  return "controller ready";
})();
