"use client";
// What students said (last 30 days): 👍/👎 on papers with what was wrong, "would you recommend Rewind" answers, and the
// kinds of crashes their browsers reported. Owner and admins only (the APIs check).
import { useEffect, useState } from "react";
import Link from "next/link";
import { authHeader } from "../feedbackSend";

type Sum = { kind: string; good: number; bad: number; n: number };
type P = { paper_id: string; score: number; reason: string | null; note: string | null; at: string; subject: string | null; year: number | null; body: string | null };
type N = { score: number; note: string; at: string };
type E = { message: string; path: string; n: number; last_at: string; ua: string };
const WHY: Record<string, string> = { wrong: "Wrong paper", blurry: "Blurry", missing: "Pages missing", other: "Other" };
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function Feedback() {
  const [d, setD] = useState<{ papers: P[]; nps: N[]; sum: Sum[] } | null>(null); const [errs, setErrs] = useState<E[] | null>(null);
  useEffect(() => {
    authHeader().then((h) => Promise.all([
      fetch("/api/feedback", { headers: h, cache: "no-store" }).then((r) => r.json()).then(setD).catch(() => setD({ papers: [], nps: [], sum: [] })),
      fetch("/api/errors", { headers: h, cache: "no-store" }).then((r) => r.json()).then((j) => setErrs(j.list || [])).catch(() => setErrs([])),
    ]));
  }, []);
  if (!d) return <p className="hint">Loading…</p>;
  const s = (k: string) => d.sum.find((x) => x.kind === k);
  const pa = s("paper"), np = s("nps");
  const nps = np && np.n ? Math.round(((np.good - np.bad) / np.n) * 100) : null;
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className="ac-card" style={{ display: "flex", gap: 28, flexWrap: "wrap", padding: 18 }}>
        <div><b style={{ fontSize: 26 }}>{pa ? `${Math.round((pa.good / pa.n) * 100)}%` : "—"}</b><br /><small>right paper ({pa?.n || 0} answers, 30 days)</small></div>
        <div><b style={{ fontSize: 26 }}>{nps ?? "—"}</b><br /><small>recommend score, −100 to 100 ({np?.n || 0} answers)</small></div>
      </div>
      <section><h3>Papers with a problem</h3>
        {!d.papers.length ? <p className="hint">Nothing reported.</p> : <ul className="ac-list">{d.papers.map((p, i) => <li key={i}><Link href={`/paper/${p.paper_id}`} prefetch={false}><b>{p.subject || "Paper"} {p.year || ""}</b><small>{[p.body, WHY[p.reason || ""] || (p.score > 0 ? "👍" : ""), p.note, when(p.at)].filter(Boolean).join(" · ")}</small></Link></li>)}</ul>}
      </section>
      <section><h3>What students wrote</h3>
        {!d.nps.length ? <p className="hint">No answers yet.</p> : <ul className="ac-list">{d.nps.map((n, i) => <li key={i}><div><b>{n.score}/10</b><small>{n.note} · {when(n.at)}</small></div></li>)}</ul>}
      </section>
      <section><h3>Crashes in students' browsers</h3>
        {errs === null ? <p className="hint">Loading…</p> : !errs.length ? <p className="hint">None reported.</p> : <ul className="ac-list">{errs.map((e, i) => <li key={i}><div><b>{e.message}</b><small>{e.n}× · last on {e.path} · {when(e.last_at)}</small></div></li>)}</ul>}
      </section>
    </div>
  );
}
