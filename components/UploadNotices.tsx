"use client";
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { supabase } from "@/lib/supabase";
import { pushSupported, subscribe } from "@/lib/push";
import "./notices.css";
import { useSheetDrag } from "./sheetDrag";

// What happened to the papers a student uploaded — shown as a pop-up wherever they are on Rewind.
// The database writes a notice when a paper goes live (straight away or after an admin's check), and the upload
// route writes one when a paper was already here or couldn't be used (kept on Cloudflare D1, via /api/notices).
// This shows the unseen ones: checked when the app opens or comes back to the screen, every 20 s for a while after
// an upload, and every 2 minutes otherwise while it's open.
type Notice = { id: string; kind: "published" | "duplicate" | "improved" | "rejected"; paper_id: string | null; title: string | null; detail: string | null; created_at: string };
type Stats = { papers_all: number; rank_all: number | null; rank_week: number | null };

const PENDING_MS = 15 * 60_000; // after an upload, check every 20 s for a while

export default function UploadNotices() {
  const [items, setItems] = useState<Notice[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const sb = useRef(supabase()).current;

  const load = useCallback(async () => {
    if (!sb || !uid) return;
    const tok = (await sb.auth.getSession()).data.session?.access_token; if (!tok) return;
    const list = ((await fetch("/api/notices", { headers: { authorization: `Bearer ${tok}` }, cache: "no-store" }).then((r) => r.json()).catch(() => ({}))).list || []) as Notice[];
    setItems(list);
    if (list.some((n) => n.kind === "published")) {
      const { data: st } = await db.rpc("my_upload_stats");
      setStats(((st || [])[0] as Stats) || null);
      try { localStorage.removeItem("rw-up-pending"); } catch { /* private mode */ }
    }
  }, [sb, uid]);

  useEffect(() => { // who is signed in; a phone that already allowed notifications is kept linked to them (once a day)
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => {
      setUid(data.session?.user.id || null);
      const t = data.session?.access_token; if (!t || !pushSupported() || Notification.permission !== "granted") return;
      try { const k = `rw-push-ok-${data.session!.user.id}`; if (Date.now() - Number(localStorage.getItem(k) || 0) < 86_400_000) return; subscribe(t).then((ok) => { if (ok) localStorage.setItem(k, String(Date.now())); }).catch(() => {}); } catch { /* private mode */ }
    });
    const { data: s } = sb.auth.onAuthStateChange((_e, x) => setUid(x?.user.id || null));
    return () => s.subscription.unsubscribe();
  }, [sb]);

  useEffect(() => {
    if (!sb || !uid) { setItems([]); return; }
    load();
    const pending = () => { try { return Date.now() - Number(localStorage.getItem("rw-up-pending") || 0) < PENDING_MS; } catch { return false; } };
    let n = 0; const tick = setInterval(() => { n++; if (document.visibilityState === "visible" && (pending() || n % 6 === 0)) load(); }, 20_000);
    const vis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", vis); window.addEventListener("rw-upload-sent", load);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", vis); window.removeEventListener("rw-upload-sent", load); };
  }, [sb, uid, load]);

  const close = async () => {
    const ids = items.map((n) => n.id); setItems([]);
    const tok = sb && ids.length ? (await sb.auth.getSession()).data.session?.access_token : null;
    if (tok) await fetch("/api/notices", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify({ ids }) }).catch(() => {});
  };

  useEffect(() => { // Esc closes, and the page behind doesn't scroll
    if (!items.length) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", k); const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; };
  });

  const sheet = useRef<HTMLDivElement>(null);
  const { close: glide } = useSheetDrag(sheet, sheet, close, items.length > 0); // phones: pull down to close
  if (!items.length) return null;
  const pub = items.filter((n) => n.kind === "published");
  const other = items.filter((n) => n.kind !== "published");
  const rank = stats?.rank_week || stats?.rank_all || null;
  const one = items.length === 1 ? items[0] : null;

  return (
    <div className="nt-back" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) glide(); }}>
      <div ref={sheet} className="nt" role="dialog" aria-modal="true" aria-labelledby="nt-h">
        <button className="nt-x" aria-label="Close" onClick={glide}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button>

        {pub.length > 0 ? (<>
          <span className="nt-ico ok" aria-hidden><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg></span>
          <h2 id="nt-h">{pub.length === 1 ? "Your paper is published" : `${pub.length} of your papers are published`}</h2>
          <p className="nt-sub">Thank you — students can find and use {pub.length === 1 ? "it" : "them"} now.</p>
          <ul className="nt-list">{pub.slice(0, 4).map((n) => (
            <li key={n.id}>{n.paper_id ? <Link href={`/paper/${n.paper_id}`} onClick={close}><b>{n.title || "Your paper"}</b>{n.detail && <span>{n.detail}</span>}</Link> : <div><b>{n.title || "Your paper"}</b>{n.detail && <span>{n.detail}</span>}</div>}</li>
          ))}{pub.length > 4 && <li className="nt-more">and {pub.length - 4} more</li>}</ul>
          <div className="nt-rank">
            <span>Your ranking has been updated</span>
            {stats && <b>{rank ? `#${rank}` : "—"}<small>{stats.rank_week ? " this week" : rank ? " overall" : ""} · {stats.papers_all} paper{stats.papers_all === 1 ? "" : "s"} shared</small></b>}
          </div>
          {other.length > 0 && <p className="nt-note">{other.map((n) => line(n)).join(" ")}</p>}
          <div className="nt-acts">
            <Link className="btn btn-primary" href="/leaderboard" onClick={close}>Check the leaderboard</Link>
            {pub.length === 1 && pub[0].paper_id && <Link className="btn" href={`/paper/${pub[0].paper_id}`} onClick={close}>View paper</Link>}
          </div>
        </>) : (<>
          <span className={`nt-ico ${other.every((n) => n.kind === "rejected") ? "bad" : ""}`} aria-hidden>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 8v5M12 16.5v.01" /><circle cx="12" cy="12" r="9" /></svg>
          </span>
          <h2 id="nt-h">{one ? head(one) : "About your uploads"}</h2>
          {one ? <p className="nt-sub">{line(one)}</p> : <ul className="nt-list">{other.slice(0, 5).map((n) => <li key={n.id}><div><b>{n.title || "Your paper"}</b><span>{line(n)}</span></div></li>)}</ul>}
          {one?.detail && one.kind === "rejected" && <p className="nt-note">{one.detail}</p>}
          <div className="nt-acts">
            {one?.paper_id && one.kind !== "rejected" && <Link className="btn btn-primary" href={`/paper/${one.paper_id}`} onClick={close}>View the paper</Link>}
            {other.some((n) => n.kind === "rejected") && <Link className="btn" href="/upload" onClick={close}>Upload another</Link>}
            <button className="btn" onClick={close}>OK</button>
          </div>
        </>)}
      </div>
    </div>
  );
}

const head = (n: Notice) => n.kind === "duplicate" ? "This paper is already on Rewind" : n.kind === "improved" ? "Thanks — your copy made a paper better" : "We couldn't publish your paper";
function line(n: Notice) {
  const t = n.title || "your paper";
  if (n.kind === "duplicate") return `Thank you! ${t} was already on Rewind, so we didn't add a second copy. Only new papers count toward your ranking.`;
  if (n.kind === "improved") return `Your upload of ${t} was clearer than the copy we had, so it replaced it. Thank you`;
  return `${n.title ? `“${n.title}”` : "Your upload"} couldn't be used — it may not be a question paper, or it was hard to read. A clear, full-page PDF or photo usually works.`;
}
