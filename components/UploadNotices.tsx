"use client";
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "./StatusBox";
import { sfx } from "@/lib/sound";
import { client } from "@/lib/authClient";
import { pushSupported, subscribe } from "@/lib/push";

// What happened to the papers a student uploaded — shown as a toast from the top wherever they are on Rewind.
// The database writes a notice when a paper goes live (straight away or after an admin's check), and the upload
// route writes one when a paper was already here or couldn't be used (kept on Cloudflare D1, via /api/notices).
// This shows the unseen ones: checked when the app opens or comes back to the screen, every 20 s for a while after
// an upload, and every 2 minutes otherwise while it's open.
type Notice = { id: string; kind: "published" | "duplicate" | "improved" | "rejected" | "request-found" | "request-dismissed"; paper_id: string | null; title: string | null; detail: string | null; created_at: string };
type Stats = { papers_all: number; rank_all: number | null; rank_week: number | null };

const PENDING_MS = 15 * 60_000; // after an upload, check every 20 s for a while

export default function UploadNotices() {
  const [uid, setUid] = useState<string | null>(null);
  const sb = useRef(client).current;
  const busy = useRef(false);

  // the unseen notices: each said once as a toast (the paper, and a button to it), then marked seen
  const load = useCallback(async () => {
    if (!sb || !uid || busy.current) return; busy.current = true;
    try {
      const tok = (await sb.auth.getSession()).data.session?.access_token; if (!tok) return;
      const list = ((await fetch("/api/notices", { headers: { authorization: `Bearer ${tok}` }, cache: "no-store" }).then((r) => r.json()).catch(() => ({}))).list || []) as Notice[];
      if (!list.length) return;
      const pub = list.filter((n) => n.kind === "published"), other = list.filter((n) => n.kind !== "published");
      if (pub.length) {
        const { data: st } = await db.rpc("my_upload_stats"); const stats = ((st || [])[0] as Stats) || null;
        try { localStorage.removeItem("rw-up-pending"); } catch { /* private mode */ }
        const rank = stats?.rank_week || stats?.rank_all || null;
        toast({ kind: "ok", text: pub.length === 1 ? `Your paper is live: ${pub[0].title || "your paper"}` : `${pub.length} of your papers are live`,
          sub: rank ? `You're #${rank} ${stats?.rank_week ? "this week" : "overall"} · ${stats!.papers_all} shared` : "Thank you, students can use it now.",
          href: pub.length === 1 && pub[0].paper_id ? `/paper/${pub[0].paper_id}` : "/leaderboard", act: pub.length === 1 && pub[0].paper_id ? "View" : "Ranks" });
      }
      if (pub.length || other.some((n) => n.kind === "request-found")) sfx("ok"); // good news, once
      for (const n of other.slice(0, 3)) toast(n.kind === "request-found"
        ? { kind: "ok", text: `We found it: ${n.title || "the paper you asked for"}`, sub: "The paper you asked for is on Rewind now.", ...(n.paper_id ? { href: `/paper/${n.paper_id}`, act: "View" } : {}) }
        : n.kind === "request-dismissed"
        ? { kind: "info", text: `Couldn't find ${n.title ? `“${n.title}”` : "your paper"}`, sub: n.detail || "We looked everywhere. If you have it, sharing it helps everyone.", href: "/upload", act: "Share" }
        : n.kind === "rejected"
        ? { kind: "warn", text: `Couldn't publish ${n.title ? `“${n.title}”` : "your upload"}`, sub: n.detail || "It may not be a question paper, or it was hard to read. A clear, full-page copy usually works.", href: "/upload", act: "Retry" }
        : { kind: "info", text: n.kind === "duplicate" ? `Already on Rewind: ${n.title || "your paper"}` : `Your copy made ${n.title || "a paper"} clearer`,
          sub: n.kind === "duplicate" ? "Thank you! Only new papers count toward your ranking." : "It replaced the copy we had. Thank you", ...(n.paper_id ? { href: `/paper/${n.paper_id}`, act: "View" } : {}) });
      await fetch("/api/notices", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify({ ids: list.map((n) => n.id) }) }).catch(() => {});
    } finally { busy.current = false; }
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
    if (!sb || !uid) return;
    load();
    const pending = () => { try { return Date.now() - Number(localStorage.getItem("rw-up-pending") || 0) < PENDING_MS; } catch { return false; } };
    let n = 0; const tick = setInterval(() => { n++; if (document.visibilityState === "visible" && (pending() || n % 6 === 0)) load(); }, 20_000);
    const vis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", vis); window.addEventListener("rw-upload-sent", load);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", vis); window.removeEventListener("rw-upload-sent", load); };
  }, [sb, uid, load]);

  return null;
}
