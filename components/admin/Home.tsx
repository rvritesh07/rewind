"use client";
// The admin's first page: what waits for a person, how today is going beside yesterday, and what's worth knowing this
// week. Every line opens the place to act on it.
import { useEffect, useState } from "react";
import type { HomeNumbers } from "@/lib/stats";
import type { Stats } from "@/lib/stats";
import { insights, type Insight } from "@/lib/insights";
import { authHeader } from "../feedbackSend";
import { nf } from "./charts";
import "./stats.css";

const rupees = (p: number) => `₹${nf(p / 100)}`;
export default function Home({ data, go, name, signOut }: { data: HomeNumbers | null; go: (to: string) => void; name: string; signOut: () => void }) {
  const [tips, setTips] = useState<Insight[] | null>(null);
  useEffect(() => { void authHeader().then((h) => fetch("/api/admin/stats?days=7", { headers: h, cache: "no-store" })).then((r) => (r.ok ? r.json() : Promise.reject())).then((s: Stats) => setTips(insights(s as never))).catch(() => setTips([])); }, []);
  const n = data?.need, t = data?.today, h = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  const todo: [number, string, string, string][] = n ? ([
    [n.uploads, "sent in by students", "Papers to approve", "inbox?view=uploads"], [n.requests, "waiting for an answer", "Paper requests", "requests"], [n.feedback, "to look at", "Problems students reported", "feedback"], [n.held, "to read or approve", "Blog", "blog"],
  ] as [number, string, string, string][]).filter((x) => x[0] > 0) : [];
  const day: [string, [number, number], ((x: number) => string)?][] = t ? [...(data?.counting ? [["Visitors", t.visitors] as [string, [number, number]]] : []), ["New accounts", t.signups], ["Downloads", t.downloads], ["Received", t.paid, rupees]] : [];
  return (
    <div className="hm">
      <h2 className="hm-hi">{h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}{name ? `, ${name}` : ""}</h2>
      <div className="hm-2"><div>
      <section className="panel an-p"><h2>Waiting for you</h2>
        {!n ? <p className="hint">Loading…</p> : !todo.length ? <p className="hm-clear">All clear. Nothing needs you right now.</p>
          : <ul className="hm-todo">{todo.map(([c, w, l, to]) => <li key={to}><button type="button" onClick={() => go(to)}><b>{nf(c)}</b><span>{l}<small>{w}</small></span></button></li>)}</ul>}
        {n && n.found > 0 && <p className="hint">Auto-fetch also found {n.found >= 1000 ? "more than 1,000" : nf(n.found)} papers it wasn&apos;t sure about. No hurry: <button type="button" onClick={() => go("inbox?view=check")}>look through them</button> when you have time.</p>}
      </section>
      {t && <section className="panel an-p"><h2>Today</h2>
        <dl className="hm-day">{day.map(([l, [a, b], f]) => <div key={l}><dt>{l}</dt><dd>{(f || nf)(a)}</dd><small>{(f || nf)(b)} yesterday</small></div>)}</dl>
        <button type="button" className="btn btn-sm" onClick={() => go("stats")}>Open Analytics</button></section>}
      </div><div>
      <section className="panel an-p"><h2>Worth knowing this week</h2>
        {!tips ? <p className="hint">Loading…</p> : !tips.length ? <p className="hint">Nothing stands out this week.</p> : <ul className="tips">{tips.slice(0, 4).map((x) => <li key={x.t}><button type="button" onClick={() => go(x.to)}>{x.t}</button></li>)}</ul>}</section>
      <section className="panel an-p"><h2>Start something</h2><div className="hm-new">
        {[["Add papers", "upload"], ["Write an article", "blog"], ["Send a notification", "notify"], ["Plan an email", "emails"]].map(([l, to]) => <button key={to} type="button" className="btn" onClick={() => go(to)}>{l}</button>)}</div></section>
      </div></div>
      <div className="hm-foot"><button type="button" className="btn btn-sm btn-ghost" onClick={() => go("team")}>Team</button><a className="btn btn-sm btn-ghost" href="/">Back to the site</a><button type="button" className="btn btn-sm btn-ghost" onClick={signOut}>Sign out</button></div>
    </div>);
}
