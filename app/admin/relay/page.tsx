"use client";
// Browser run — the runner window. Opened as a small popup by the helper pasted into an official site's tab (e.g.
// www.upsc.gov.in), so both stay on screen: Chrome freezes a tab that is out of sight, which stalled runs where the
// site and the admin page shared one window. It asks that tab for each paper (one at a time, at the helper's polite pace),
// puts the PDF in our storage and asks the server to file it with the source's rules. Nothing here runs on its own:
// it needs the signed-in admin and the site tab that opened it.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Job = { source: string; match?: string; tag?: string; label?: string };
type Msg = { relay: true; id?: string; ok?: boolean; error?: string; ready?: boolean; buf?: ArrayBuffer; html?: string; url?: string };

const slug = (s: string) => String(s || "paper").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "paper";

export default function RelayRunner() {
  const [state, setState] = useState("waiting for the site tab");
  const [counts, setCounts] = useState({ published: 0, review: 0, skipped: 0, failed: 0, remaining: 0 });
  const [current, setCurrent] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const stop = useRef(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; started.current = true;
    const q = new URLSearchParams(location.search);
    const site = q.get("site") || "";
    let jobs: Job[] = [];
    try { jobs = JSON.parse(q.get("jobs") || "[]"); } catch { /* shown below */ }
    const opener = window.opener as Window | null;
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(site) || !opener || !jobs.length) { setState("Open this from the site tab (missing site, jobs or opener)."); return; }

    const add = (l: string) => setLog((x) => [...x.slice(-60), `${new Date().toLocaleTimeString()} ${l}`]);
    const waiting = new Map<string, { res: (m: Msg) => void; rej: (e: Error) => void }>();
    let n = 0, ready = false;
    window.addEventListener("message", (e: MessageEvent<Msg>) => {
      if (e.origin !== site || e.source !== opener || !e.data || !e.data.relay) return;
      if (e.data.ready) { ready = true; return; }
      const w = e.data.id ? waiting.get(e.data.id) : undefined; if (!w) return;
      waiting.delete(e.data.id!); if (e.data.ok) w.res(e.data); else w.rej(new Error(e.data.error || "failed"));
    });
    const ask = (cmd: string, url: string, ms: number) => new Promise<Msg>((res, rej) => {
      const id = `q${++n}`; waiting.set(id, { res, rej }); opener.postMessage({ relay: true, id, cmd, url }, site);
      setTimeout(() => { if (waiting.delete(id)) rej(new Error("timeout")); }, ms);
    });
    const token = async () => (await supabase()?.auth.getSession())?.data.session?.access_token || "";
    const api = async (body: object) => {
      const r = await fetch("/api/admin/crawl", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`); return j;
    };

    (async () => {
      for (let i = 0; i < 30 && !ready; i++) { opener.postMessage({ relay: true, hello: true }, site); await new Promise((r) => setTimeout(r, 1000)); }
      if (!ready) { setState("The site tab did not answer."); return; }
      let lock: { release: () => Promise<void> } | null = null;
      try { lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") || null; } catch { /* screen may sleep */ }
      const c = { published: 0, review: 0, skipped: 0, failed: 0, remaining: 0 };
      let failedRun = 0;
      for (const job of jobs) {
        if (stop.current) break;
        setState(`running: ${job.label || job.match || job.source}`);
        for (;;) {
          if (stop.current) break;
          const pend = await api({ action: "relay-pending", sourceId: job.source, match: job.match, limit: 10 }).catch((e) => { add(`list failed: ${e.message}`); return null; });
          if (!pend) break;
          c.remaining = pend.total; setCounts({ ...c });
          if (!pend.items.length) break;
          let moved = 0;
          for (const it of pend.items as Array<{ id: string; url: string; name: string }>) {
            if (stop.current) break;
            setCurrent(it.name || it.url);
            try {
              const f = await ask("file", it.url, 90000);
              const pre = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token()}` }, body: JSON.stringify({ path: `auto/relay/${slug(job.tag || "site")}/${slug(it.name)}-${Math.random().toString(36).slice(2, 8)}.pdf` }) }).then((x) => x.json());
              if (!pre.url) throw new Error(pre.error || "no upload link");
              const put = await fetch(pre.url, { method: "PUT", headers: { "content-type": "application/pdf" }, body: f.buf }); if (!put.ok) throw new Error(`upload ${put.status}`);
              const r = await api({ action: "relay-file", itemId: it.id, path: pre.path });
              moved++; failedRun = 0;
              if (r.status === "published") c.published++; else if (r.status === "review") c.review++; else c.skipped++;
              if (r.status !== "published") add(`${r.status}: ${it.name}${r.reason ? ` — ${r.reason}` : ""}`);
            } catch (err) {
              c.failed++; failedRun++; add(`failed: ${it.name}: ${(err as Error).message}`);
              if (failedRun >= 12) { stop.current = true; add("stopped: 12 failures in a row"); }
            }
            setCounts({ ...c });
          }
          if (!moved) break; // nothing moved this round: leave the rest for another run
        }
      }
      setCurrent(""); setState(stop.current ? "stopped" : "finished"); lock?.release().catch(() => {});
    })().catch((e) => setState(`error: ${(e as Error).message}`));
  }, []);

  return (
    <main style={{ fontFamily: "Georgia, 'Times New Roman', serif", padding: 16, maxWidth: 520, margin: "0 auto", color: "#1d1d1f", background: "#fff", minHeight: "100vh" }}>
      <h1 style={{ fontSize: 20, margin: "0 0 4px" }}>Browser run</h1>
      <p style={{ margin: "0 0 12px", fontSize: 14, color: "#555" }}>Keep this window and the site tab open and on screen. It fetches one paper at a time.</p>
      <p style={{ fontSize: 15, margin: "0 0 8px" }}><b>{state}</b></p>
      <p style={{ fontSize: 15, margin: "0 0 8px" }}>Published {counts.published} · Inbox {counts.review} · Skipped {counts.skipped} · Failed {counts.failed} · Waiting {counts.remaining}</p>
      {current ? <p style={{ fontSize: 13, color: "#555", margin: "0 0 8px" }}>Now: {current}</p> : null}
      <button onClick={() => { stop.current = true; setState("stopping after this paper…"); }} style={{ padding: "8px 14px", fontSize: 14 }}>Stop</button>
      <pre style={{ fontSize: 12, whiteSpace: "pre-wrap", marginTop: 12, color: "#333" }}>{log.join("\n")}</pre>
    </main>
  );
}
