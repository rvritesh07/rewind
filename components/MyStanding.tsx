"use client";
// The signed-in student's own place on the leaderboard, read live with their session.
import { db } from "@/lib/db/client";
import BadgeIcon from "./BadgeIcon";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { client } from "@/lib/authClient";
import { badgeFor, nextBadge, type MyStats, type Period } from "@/lib/leaderboard";
import type { Lang } from "@/lib/i18n";

/** signedIn: a hint from the server (the rw_me cookie), so the placeholder has the same shape as the card that replaces it. */
export default function MyStanding({ lang, period, signedIn = false }: { lang: Lang; period: Period; signedIn?: boolean }) {
  const hi = lang === "hi";
  const [st, setSt] = useState<MyStats | null | undefined>(undefined); // undefined = loading, null = signed out
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const sb = client;
    let live = true;
    const load = async () => {
      const { data: u } = await sb.auth.getUser(); if (!u.user) { if (live) setSt(null); return; }
      const { data, error } = await db.rpc("my_upload_stats"); if (error) { if (live) setGone(true); return; } /* the card steps aside rather than showing zeros as if they had none */ if (live) setSt(((data || [])[0] as MyStats) || { papers_all: 0, papers_week: 0, papers_month: 0, rank_all: null, rank_week: null, rank_month: null, helped: 0, pending: 0 });
    };
    load(); const { data: sub } = sb.auth.onAuthStateChange(() => load());
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, []);

  // while loading: the same card, empty — so nothing jumps when the numbers arrive
  if (gone) return null;
  if (st === undefined && signedIn) return (
    <div className="lb-me sk" aria-hidden="true">
      <div className="lb-me-top"><div className="lb-me-rank"><small>&nbsp;</small><b>&nbsp;</b></div><div className="lb-me-nums"><span><i className="skl" style={{ width: 120 }} /></span><span><i className="skl" style={{ width: 150 }} /></span></div></div>
      <div className="lb-me-badge"><span><i className="skl" style={{ width: 80 }} /></span><span className="nx"><i className="skl" style={{ width: 110 }} /></span></div>
      <div className="lb-me-bar"><span style={{ width: "4%" }} /></div>
      <span className="btn lb-up" style={{ visibility: "hidden" }}>&nbsp;</span>
    </div>
  );
  // signed out (the server's hint says so, or the check found no session): the real card straight away — no grey placeholder first
  if (!st) return (
    <div className="lb-me guest">
      <div><b>{hi ? "अपना नाम बोर्ड पर लाएँ" : "Get your name on the board"}</b><p>{hi ? "साइन इन करें और पेपर अपलोड करें। अप्रूव होते ही आपका नाम यहाँ दिखेगा।" : "Sign in and upload a paper. Your name shows here as soon as it's approved."}</p></div>
      <div className="lb-me-cta"><Link className="btn" href="/account?mode=signin&next=/leaderboard">{hi ? "साइन इन" : "Sign in"}</Link></div>{/* uploading is offered once, below */}
    </div>
  );
  const rank = period === "week" ? st.rank_week : period === "month" ? st.rank_month : st.rank_all;
  const n = period === "week" ? st.papers_week : period === "month" ? st.papers_month : st.papers_all;
  const b = badgeFor(st.papers_all); const nb = nextBadge(st.papers_all);
  const prev = b?.at ?? 0; const pct = nb ? Math.round(((st.papers_all - prev) / (nb.at - prev)) * 100) : 100;
  const per = { week: hi ? "इस हफ़्ते" : "this week", month: hi ? "इस महीने" : "this month", all: hi ? "अब तक" : "all time" }[period];
  return (
    <div className="lb-me">
      <div className="lb-me-top">
        <div className="lb-me-rank"><small>{hi ? "आपकी रैंक" : "Your rank"} · {per}</small><b>{rank ? `#${rank}` : "—"}</b></div>
        <div className="lb-me-nums">
          <span><b>{n}</b>{hi ? "पेपर" : n === 1 ? "paper" : "papers"} {per}</span>
          <span><b>{st.helped}</b>{hi ? "डाउनलोड" : "downloads of your papers"}</span>
          {st.pending > 0 && <span><b>{st.pending}</b>{hi ? "रिव्यू में" : "waiting for review"}</span>}
        </div>
      </div>
      <div className="lb-me-badge">
        <span>{b ? <><BadgeIcon k={b.icon} /> {hi ? b.hi : b.en}</> : hi ? "अभी कोई बैज नहीं" : "No badge yet"}</span>
        {nb && <span className="nx">{hi ? `${nb.hi} बैज तक ${nb.at - st.papers_all} पेपर और` : <>{nb.at - st.papers_all} more to <BadgeIcon k={nb.icon} /> {nb.en}</>}</span>}
      </div>
      <div className="lb-me-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${Math.max(4, pct)}%` }} /></div>
      {!rank && n > 0 && <p className="lb-me-hint">{hi ? "टीम अकाउंट सार्वजनिक बोर्ड पर रैंक नहीं होते।" : "Team accounts aren't ranked on the public board."}</p>}
      {!rank && !n && <p className="lb-me-hint">{hi ? `${per} अभी आपका कोई अप्रूव्ड पेपर नहीं है। एक अपलोड करें और बोर्ड पर आएँ।` : `No approved papers ${per} yet. Upload one to join the board.`}</p>}
      <Link className="btn lb-up" href="/upload">{hi ? "एक और पेपर अपलोड करें" : "Upload another paper"}</Link>
    </div>
  );
}
