"use client";
// Analytics: how Rewind is doing, in five views over one period (7, 30 or 90 days). The numbers come from
// /api/admin/stats, worked out at most once an hour. Visits are Rewind's own counts (lib/visits): totals, never people.
import { useCallback, useEffect, useState } from "react";
import type { Stats } from "@/lib/stats";
import { insights } from "@/lib/insights";
import { authHeader } from "../feedbackSend";
import { Columns, nf, Rank, Tile, type RankRow } from "./charts";
import { useView } from "./view";
import Searches from "./Searches";
import "./stats.css";

const VIEWS = ["overview", "audience", "papers", "money", "searches"] as const;
const NAMES = { overview: "Overview", audience: "Audience", papers: "Papers", money: "Limit & money", searches: "Searches" };
const N = (x: unknown) => Number(x || 0), rupees = (p: number) => `₹${nf(p / 100)}`, pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const hour = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
const DAY = 86400_000;
type R = { d?: string; k?: string; n?: number; kind?: string };

export default function Analytics({ go }: { go: (to: string) => void }) {
  const [view, setView] = useView(VIEWS, "overview"); const [days, setDays] = useState(30); const [s, setS] = useState<Stats | null>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(true); const [metric, setMetric] = useState("visitors");
  const load = useCallback(async (d: number, fresh = false) => {
    setBusy(true); setErr("");
    try { const r = await fetch(`/api/admin/stats?days=${d}${fresh ? "&fresh=1" : ""}`, { headers: await authHeader(), cache: "no-store" }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setS(j as Stats); }
    catch (e) { setErr((e as Error).message || "Couldn't load the numbers."); } finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(days); }, [days, load]);
  const bar = (
    <div className="an-bar">
      <div className="seg2" role="tablist" aria-label="Analytics">{VIEWS.map((k) => <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}>{NAMES[k]}</button>)}</div>
      {view !== "searches" && <div className="lang" role="group" aria-label="Period">{[7, 30, 90].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</button>)}</div>}
    </div>);
  if (view === "searches") return <div className="an">{bar}<Searches /></div>;
  if (!s) return <div className="an">{bar}<div className="panel"><p className="hint">{err || "Working out the numbers…"}</p>{err && <button type="button" className="btn btn-sm" onClick={() => load(days)}>Try again</button>}</div></div>;

  const rows = (k: string) => ((s as unknown as Record<string, R[]>)[k] || []), first = (k: string) => (rows(k)[0] || {}) as Record<string, unknown>;
  const list = Array.from({ length: s.days }, (_, i) => new Date(Date.parse(`${s.since}T12:00:00Z`) + i * DAY).toISOString().slice(0, 10));
  const daily = (r: R[]) => { const m = new Map<string, number>(); for (const x of r) m.set(String(x.d), (m.get(String(x.d)) || 0) + N(x.n)); return list.map((k) => ({ k, n: m.get(k) || 0 })); };
  const now = (r: R[]) => r.reduce((a, x) => a + (String(x.d) >= s.since ? N(x.n) : 0), 0), then = (r: R[]) => r.reduce((a, x) => a + (String(x.d) < s.since ? N(x.n) : 0), 0);
  const kind = (k: string) => rows("visits").filter((x) => x.kind === k);
  const by = (r: R[]): RankRow[] => { const m = new Map<string, number>(); for (const x of r) if (String(x.d) >= s.since) m.set(String(x.k), (m.get(String(x.k)) || 0) + N(x.n)); return [...m].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n); };
  const list2 = (k: string): RankRow[] => rows(k).map((x) => ({ k: String(x.k), n: N(x.n) }));
  const began = first("began") as { visits?: string; dl?: string }, counting = !!began.visits;
  // compare with the period before only when it was being counted all through
  const cmp = (r: R[], from?: string | null) => (from === undefined || (from && from <= s.prev) ? { now: now(r), then: then(r) } : null);
  const ev = (k: string) => now(kind("ev").filter((x) => x.k === k));
  const M: Record<string, { label: string; rows: R[]; from?: string | null; fmt?: (n: number) => string; off?: boolean }> = {
    visitors: { label: "Visitors", rows: kind("who"), from: began.visits || null, off: !counting }, views: { label: "Pages opened", rows: rows("views"), from: began.visits || null, off: !counting },
    signups: { label: "New accounts", rows: rows("signups") }, downloads: { label: "Downloads", rows: rows("dl"), from: began.dl || null },
    searches: { label: "Searches", rows: rows("searches") }, saved: { label: "Papers saved", rows: rows("saved") }, requests: { label: "Papers requested", rows: rows("requests") }, paid: { label: "Received", rows: rows("pay"), fmt: rupees },
  };
  const m = M[metric].off ? "signups" : metric, note = <p className="hint">Visits are counted from the day this update goes live. Come back tomorrow for the first ones.</p>;
  const panel = (title: string, body: React.ReactNode, sub?: string) => <section className="panel an-p"><h2>{title}</h2>{sub && <p className="hint">{sub}</p>}{body}</section>;
  const usage = rows("usage") as (R & { w?: number })[], used = usage.reduce((a, x) => a + N(x.n), 0) / Math.max(usage.length, 1) / s.max.reads;
  const h = first("hit"), hit = N(h.students), mood = (k: string) => (rows("mood").find((x) => x.kind === k) || {}) as { s?: number; n?: number };
  const visitors = now(kind("who")), dlers = N(first("dlers").n), pays = rows("pay").reduce((a, x) => a + (String(x.d) >= s.since ? N((x as { c?: number }).c) : 0), 0);
  const tips = insights(s as never).filter((x) => x.to !== "stats");
  const steps: [string, number, boolean?][] = [["Visitors, each day added up", visitors, !counting], ["Made an account", now(rows("signups"))], ["Downloaded a paper", dlers], [`Used up ${s.limit} free downloads in a day`, hit], ["Met the limit card", ev("limit"), !counting], ["Opened the Plus page", ev("plus"), !counting], ["Started paying", ev("checkout"), !counting], ["Paid", pays]];
  const top = Math.max(...steps.map((x) => x[1]), 1);

  return (
    <div className={`an${busy ? " busy" : ""}`} aria-busy={busy}>
      {bar}
      {err && <p className="msg err" role="alert">{err}</p>}
      {view === "overview" && <>
        <div className="tls">{Object.entries(M).map(([k, x]) => <Tile key={k} label={x.label} value={x.off ? "–" : (x.fmt || nf)(now(x.rows))} was={cmp(x.rows, x.from)} days={s.days} hint={x.off ? "Counted once live" : x.from && x.from > s.prev ? `Counted since ${new Date(x.from).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : undefined} on={m === k} onClick={() => setMetric(k)} />)}</div>
        {panel(`${M[m].label} each day`, <Columns key={`${m}-${s.days}`} data={daily(M[m].rows)} name={M[m].label} fmt={M[m].fmt} />)}
        <div className="an-2">
          {panel("Worth knowing", tips.length ? <ul className="tips">{tips.map((x) => <li key={x.t}><button type="button" onClick={() => go(x.to)}>{x.t}</button></li>)}</ul> : <p className="hint">Nothing stands out in this period.</p>)}
          {panel("Is it healthy?", <dl className="facts">
            <div><dt>Right paper</dt><dd>{pct(N(mood("paper").s), N(mood("paper").n))}<small>{nf(N(mood("paper").n))} downloads checked</small></dd></div>
            <div><dt>Rating</dt><dd>{N(mood("star").n) ? (N(mood("star").s) / N(mood("star").n)).toFixed(1) : "–"}<small>{nf(N(mood("star").n))} rating{N(mood("star").n) === 1 ? "" : "s"}</small></dd></div>
            <div><dt>Database use</dt><dd>{(used * 100).toFixed(1)}%<small>of what your plan includes, on an average day</small></dd></div>
          </dl>)}
        </div>
      </>}
      {view === "audience" && <>
        <div className="tls">
          <Tile label="Accounts in all" value={nf(N(first("people").n))} hint={`${nf(N(first("people").active))} signed in this period`} />
          <Tile label="New accounts" value={nf(now(rows("signups")))} was={cmp(rows("signups"))} days={s.days} />
          <Tile label="Notifications on" value={nf(N(first("phones").n))} hint={`${pct(N(first("phones").n), N(first("people").n))} of accounts`} />
          <Tile label="Asked Revi" value={nf(N(first("revi").n))} hint="Students who opened a new paper in Revi" />
        </div>
        {!counting ? panel("Visits", note) : <>
          <div className="an-2">
            {panel("Where they come from", <Rank rows={by(kind("src"))} share={now(kind("src"))} empty="No visits yet." />, "Apps like WhatsApp often don't say where a tap came from; those visits count as Direct.")}
            {panel("Most opened pages", <Rank rows={list2("pages").map((x) => ({ ...x, href: x.k, k: x.k === "/" ? "Home" : x.k }))} empty="No pages yet." />, "Paper pages are in the Papers view.")}
          </div>
          <div className="an-2">
            {panel("New or coming back", <Rank rows={by(kind("who")).map((x) => ({ ...x, k: x.k === "new" ? "First visit" : "Coming back" }))} share={visitors} empty="No visits yet." />, "Counted once a day for each browser.")}
            {panel("Phone or computer", <Rank rows={by(kind("dev"))} share={now(kind("dev"))} empty="No visits yet." />)}
          </div>
          {panel("Busiest hours", <Columns key={s.days} data={Array.from({ length: 24 }, (_, i) => { const k = String(i).padStart(2, "0"); return { k, n: now(kind("hour").filter((x) => x.k === k)) }; })} name="Visits by hour" label={(k) => hour(+k)} long={(k) => `${hour(+k)} to ${hour((+k + 1) % 24)}`} />, "India time. A good time to post is an hour before the peak.")}
        </>}
      </>}
      {view === "papers" && <>
        <div className="tls">
          <Tile label="Downloads" value={nf(now(rows("dl")))} was={cmp(rows("dl"), began.dl || null)} days={s.days} hint={began.dl ? `Counted since ${new Date(began.dl).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : undefined} />
          <Tile label="Students who downloaded" value={nf(dlers)} hint={dlers ? `${(now(rows("dl")) / dlers).toFixed(1)} papers each` : undefined} />
          <Tile label="Papers saved" value={nf(now(rows("saved")))} was={cmp(rows("saved"))} days={s.days} />
          <Tile label="Papers requested" value={nf(now(rows("requests")))} was={cmp(rows("requests"))} days={s.days} />
        </div>
        <div className="an-2">{panel("Downloads by class or course", <Rank rows={list2("classes")} share={now(rows("dl"))} empty="No downloads yet." />)}{panel("Exam years they want", <Rank rows={list2("years")} share={now(rows("dl"))} empty="No downloads yet." />)}</div>
        <div className="an-2">{panel("Top subjects", <Rank rows={list2("subjects")} empty="No downloads yet." />)}{panel("Top papers", <Rank rows={rows("papers").map((x) => ({ k: String(x.k), n: N(x.n), href: `/paper/${(x as { id?: string }).id}` }))} empty="No downloads yet." />)}</div>
        <div className="an-2">{panel("Searched, but not found", <Rank rows={list2("missing").map((x) => ({ ...x, href: `/papers?q=${encodeURIComponent(x.k)}` }))} empty="Every search found something." />, "Open one to see what it finds today.")}{panel("Asked for by students", <Rank rows={list2("asked").map((x) => ({ ...x, onClick: () => go("requests") }))} empty="No requests in this period." />)}</div>
      </>}
      {view === "money" && <>
        <div className="tls">
          <Tile label="Received" value={rupees(now(rows("pay")))} was={cmp(rows("pay"))} days={s.days} hint={`${pays} payment${pays === 1 ? "" : "s"}`} />
          <Tile label="On Plus now" value={nf(N(first("plus").n))} hint={`${pct(N(first("plus").n), N(first("people").n))} of accounts`} />
          <Tile label="Used up their free downloads" value={nf(hit)} hint={`${pct(hit, dlers)} of students who downloaded`} />
          <Tile label="Of those, paid" value={nf(N(h.paid))} hint={hit ? pct(N(h.paid), hit) : undefined} />
        </div>
        {panel("From a visit to paying", <ol className="steps">{steps.map(([l, n, off], i) => { const was = steps.slice(0, i).reverse().find((x) => !x[2])?.[1] || 0; return <li key={l}><span>{l}</span><b>{off ? "–" : nf(n)}{!off && was > 0 && n <= was && <em>{pct(n, was)} of the step before</em>}</b><i aria-hidden="true"><u style={{ width: `${off ? 0 : (n / top) * 100}%` }} /></i></li>; })}</ol>, counting ? "How many got to each step in this period. Look for the biggest drop." : "Steps with a dash are counted once this update is live.")}
        <div className="an-2">
          {panel("After the free downloads run out", hit ? <dl className="facts">
            <div><dt>Came back another day</dt><dd>{pct(N(h.back), N(h.could))}<small>{nf(N(h.back))} of {nf(N(h.could))} students who had the chance</small></dd></div>
            <div><dt>Took one subject only</dt><dd>{pct(N(h.one), N(h.times))}<small>the same subject, several years</small></dd></div>
            <div><dt>Said yes to supporting</dt><dd>{counting && ev("ask") ? pct(ev("askyes"), ev("ask")) : "–"}<small>{counting ? `${nf(ev("askyes"))} of ${nf(ev("ask"))} who were asked` : "Counted once live"}</small></dd></div>
          </dl> : <p className="hint">Nobody has used up their free downloads in this period.</p>)}
          {panel("Use them up most often", <Rank rows={rows("hitWho").map((x) => { const w = x as unknown as { name: string | null; email: string; days: number; last: string }; return { k: w.name || w.email, n: N(w.days), note: `Last on ${new Date(w.last).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`, onClick: () => go(`students?q=${encodeURIComponent(w.email)}`) }; })} fmt={(n) => `${n} day${n === 1 ? "" : "s"}`} empty="Nobody yet." />, "The students most likely to support Rewind.")}
        </div>
        {panel("Students who used them up, each day", <Columns key={s.days} data={daily(rows("hitDays"))} name="Students at the limit" />)}
      </>}
      <p className="hint an-foot">Worked out {new Date(s.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}, and at most once an hour. <button type="button" onClick={() => load(days, true)} disabled={busy}>{busy ? "Working…" : "Refresh now"}</button></p>
    </div>);
}
