"use client";
// The admin panel's activity strip: a thin bar at the top while anything is loading or saving, a small note that says
// what is going on (and when it is taking long), and a short red note when a request fails. Counts every call the
// panel makes to the site's own /api routes.
import { useEffect, useRef, useState } from "react";

type Fail = { what: string; status: number; at: number };
const NAMES: Record<string, string> = { "/api/db": "Loading data", "/api/admin/crawl": "Auto-fetch", "/api/admin/bundle": "Splitting a combined PDF", "/api/storage/presign": "Uploading", "/api/requests": "Requests", "/api/team": "Team" };
const nameOf = (u: string) => NAMES[u] || (u.startsWith("/api/admin") ? "Admin task" : "Working");

export default function Activity() {
  const [live, setLive] = useState<Map<number, { what: string; at: number }>>(new Map());
  const [fail, setFail] = useState<Fail | null>(null); const [, tick] = useState(0); const id = useRef(0);
  useEffect(() => {
    const orig = window.fetch;
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
      const path = url.startsWith("/") ? url.split("?")[0] : (() => { try { const u = new URL(url); return u.origin === location.origin ? u.pathname : ""; } catch { return ""; } })();
      if (!path.startsWith("/api/") || path === "/api/catalog") return orig(input, init);
      const k = ++id.current; const what = nameOf(path);
      setLive((m) => new Map(m).set(k, { what, at: Date.now() }));
      try {
        const r = await orig(input, init);
        if (r.status >= 400 && r.status !== 401) setFail({ what, status: r.status, at: Date.now() });
        return r;
      } catch (e) { setFail({ what, status: 0, at: Date.now() }); throw e; }
      finally { setLive((m) => { const n = new Map(m); n.delete(k); return n; }); }
    };
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => { window.fetch = orig; clearInterval(t); };
  }, []);
  useEffect(() => { if (!fail) return; const t = setTimeout(() => setFail(null), 6000); return () => clearTimeout(t); }, [fail]);
  const list = [...live.values()]; const oldest = list.reduce((a, x) => Math.min(a, x.at), Infinity);
  const secs = list.length ? Math.floor((Date.now() - oldest) / 1000) : 0;
  const shown = list.length > 0 && Date.now() - oldest > 150;
  const main = list.length ? list.sort((a, b) => a.at - b.at)[0].what : "";
  return (
    <>
      <div className={`act-bar${shown ? " on" : ""}`} aria-hidden="true" />
      <div className="act-note" role="status" aria-live="polite">
        {shown && <span className="act-pill">{main}{list.length > 1 ? ` + ${list.length - 1} more` : ""}{secs >= 5 ? ` · ${secs}s — still working` : "…"}</span>}
        {fail && <span className="act-pill bad">{fail.what} failed{fail.status ? ` (error ${fail.status})` : " (no connection)"}. Try again.</span>}
      </div>
    </>
  );
}
