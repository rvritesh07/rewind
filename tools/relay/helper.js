// Browser run — helper. Pasted into a tab of the official site (e.g. www.upsc.gov.in) that the Rewind admin tab opened.
// It only reads pages and PDFs of its own site, one at a time with a pause, honours the site's robots.txt, and hands
// them to the Rewind admin tab that opened it. It talks to nobody else.
(() => {
  const ADMIN = "https://rewind-pyq.vercel.app";
  const GAP = 5000; // ms between requests to the site (UPSC starts stalling downloads when asked faster)
  const MAX = 80 * 1024 * 1024;
  let last = 0, rules = null;
  // Chrome stretches timers in background tabs to once a minute; a worker's timers are left alone, so the pause stays as set.
  const sleep = (() => {
    try {
      const w = new Worker(URL.createObjectURL(new Blob(["onmessage=(e)=>setTimeout(()=>postMessage(e.data.id),e.data.ms)"], { type: "text/javascript" })));
      let k = 0; const p = new Map(); w.onmessage = (e) => { const r = p.get(e.data); p.delete(e.data); if (r) r(); };
      return (ms) => new Promise((r) => { const id = ++k; p.set(id, r); w.postMessage({ id, ms }); });
    } catch { return (ms) => new Promise((r) => setTimeout(r, ms)); }
  })();
  const wait = async () => { const d = last + GAP - Date.now(); last = Math.max(Date.now(), last + GAP); if (d > 0) await sleep(d); }; // each request books its own slot
  async function allowed(u) {
    if (!rules) {
      rules = [];
      try {
        const r = await fetch("/robots.txt", { cache: "no-store" }); const t = r.ok ? await r.text() : "";
        if (r.ok && !/<html/i.test(t)) {
          let mine = false;
          for (const raw of t.split(/\r?\n/)) {
            const l = raw.replace(/#.*/, "").trim(); const i = l.indexOf(":"); if (i < 0) continue;
            const k = l.slice(0, i).trim().toLowerCase(), v = l.slice(i + 1).trim();
            if (k === "user-agent") mine = v === "*"; else if (mine && (k === "allow" || k === "disallow") && v) rules.push({ allow: k === "allow", path: v });
          }
        }
      } catch { /* no robots.txt: allowed */ }
    }
    const p = new URL(u).pathname; let best = null;
    for (const r of rules) {
      const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
      if (re.test(p) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
    }
    return !best || best.allow;
  }
  window.addEventListener("message", async (e) => {
    if (e.origin !== ADMIN || !e.data || !e.data.relay) return;
    const { id, cmd, url } = e.data; const reply = (o, tr) => e.source.postMessage({ relay: true, id, ...o }, ADMIN, tr || []);
    try {
      const u = new URL(url, location.href); if (u.origin !== location.origin) throw new Error("other site");
      if (!(await allowed(u.toString()))) throw new Error("robots.txt disallows " + u.pathname);
      await wait();
      const ac = new AbortController(); sleep(75000).then(() => ac.abort()); // a stuck download is dropped, not left hanging
      const r = await fetch(u.toString(), { cache: "no-store", credentials: "omit", signal: ac.signal }); if (!r.ok) throw new Error("HTTP " + r.status);
      if (cmd === "page") {
        const html = (await r.text()).replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
        reply({ ok: true, html, url: r.url }); return;
      }
      const buf = await r.arrayBuffer(); if (buf.byteLength > MAX) throw new Error("file too large");
      const h = new Uint8Array(buf, 0, Math.min(1024, buf.byteLength)); let pdf = false;
      for (let i = 0; i + 4 < h.length; i++) if (h[i] === 37 && h[i + 1] === 80 && h[i + 2] === 68 && h[i + 3] === 70) { pdf = true; break; }
      if (!pdf) throw new Error("not a PDF");
      reply({ ok: true, buf, size: buf.byteLength }, [buf]);
    } catch (err) { reply({ ok: false, error: String((err && err.message) || err) }); }
  });
  if (window.opener) window.opener.postMessage({ relay: true, ready: true, origin: location.origin }, ADMIN);
  return "helper ready";
})();
