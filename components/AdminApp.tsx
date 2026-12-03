"use client";
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, isConfigured } from "@/lib/supabase";
import { Sources } from "./admin/Crawler";
import { AddPapers, CatalogHub, InboxHub } from "./admin/Hubs";
import Activity from "./admin/Activity";
import Searches from "./admin/Searches";
import Notify from "./admin/Notify";
import Team from "./admin/Team";
import Students from "./admin/Students";
import SignInFlow from "./auth/SignInFlow";
import { Manager } from "./admin/Sections";

// The admin sections, grouped the way the work happens: what needs you now, the papers themselves, the structure of
// the site, and what students look for. Each tab has its own address (/admin?tab=…) so refresh and Back work.
const GROUPS = [
  { name: "Needs you", tabs: [["inbox", "Inbox", "Everything that needs a person: papers to check, combined PDFs, students' requests and failures."]] },
  { name: "Papers", tabs: [["upload", "Add papers", "One place for every upload. Rewind works out the rest."], ["manage", "Manage papers", "Find any paper on the site to fix its details, hide it or delete it."], ["sources", "Auto-fetch", "Official websites Rewind checks every day."]] },
  { name: "Site", tabs: [["catalog", "Catalog", "Boards, universities and exams with their courses and subjects; categories, year notes and imports."]] },
  { name: "Students", tabs: [["students", "Students & Plus", "Every account, whether it's on Plus, and what it paid. Owner and admins only."], ["notify", "Notifications", "Send a short announcement to students' phones: everyone, or one university or course."], ["searches", "Insights", "What students type into search, and what found nothing."]] },
  { name: "Team", tabs: [["team", "Team", "Who else can work here, with what role, and what everyone did."]] },
] as const;
// older addresses (/admin?tab=split …) open their new home
const MOVED: Record<string, [string, string]> = { split: ["inbox", "split"], requests: ["inbox", "requests"], categories: ["catalog", "categories"], notes: ["catalog", "notes"], import: ["catalog", "import"] };
type Tab = (typeof GROUPS)[number]["tabs"][number][0];
const ALL = (GROUPS as unknown as { tabs: [Tab, string, string][] }[]).flatMap((g) => g.tabs);
const isTab = (t: string | null): t is Tab => ALL.some(([k]) => k === t);
// what each team role sees (owner and admin see everything)
const LIMITED: Record<string, Tab[]> = { uploader: ["inbox", "upload"], reviewer: ["inbox"] };
const allowed = (role: string | null, t: Tab) => !!role && (!LIMITED[role] || LIMITED[role].includes(t));

export default function AdminApp() {
  const sb = supabase();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null | undefined>(undefined); // undefined = checking
  const isAdmin = role === undefined ? null : !!role;
  const [tab, setTabState] = useState<Tab>("inbox");
  // the tab lives in the address: refresh keeps it, Back goes to the previous tab
  useEffect(() => {
    const read = () => { const q = new URLSearchParams(location.search); const t = q.get("tab");
      if (t && MOVED[t]) { const [to, view] = MOVED[t]; const u = new URL(location.href); u.searchParams.set("tab", to); u.searchParams.set("view", view); history.replaceState(null, "", u); setTabState(to as Tab); return; }
      setTabState(isTab(t) ? t : "inbox"); };
    read(); addEventListener("popstate", read); return () => removeEventListener("popstate", read);
  }, []);
  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    const u = new URL(location.href); u.search = t === "inbox" ? "" : `?tab=${t}`; // a tab opens on its first view
    if (u.href !== location.href) history.pushState(null, "", u);
    window.scrollTo({ top: 0 });
  }, []);
  // admin is a work screen: the student site's menus, footer and bottom bar step aside (see .admin-on in CSS)
  useEffect(() => { document.documentElement.classList.add("admin-on"); return () => document.documentElement.classList.remove("admin-on"); }, []);
  // Every form row here is <div class="field"><label>Name</label><input/select/textarea></div> (about 60 of them): link
  // each label to its control, so tapping the label focuses it and screen readers say the field's name. Also for rows
  // that appear later (tabs, dialogs). shortcut: done in the page rather than in each row; fine while rows keep that shape.
  useEffect(() => {
    let n = 0;
    const link = () => document.querySelectorAll<HTMLElement>(".admin .field").forEach((f) => {
      const l = f.querySelector<HTMLLabelElement>(":scope > label:not([for])"); const c = f.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");
      if (!l || !c || c.closest(".field") !== f) return;
      if (!c.id) c.id = `af-${++n}`; l.htmlFor = c.id;
    });
    link(); const mo = new MutationObserver(link); mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  // other parts of admin can send you to a tab ("Add it in the Catalog")
  useEffect(() => { const go = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (isTab(t)) setTab(t); }; addEventListener("rw:admin-tab", go); return () => removeEventListener("rw:admin-tab", go); }, [setTab]);
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);
  const [counts, setCounts] = useState<{ inbox: number; requests: number; split: number }>({ inbox: 0, requests: 0, split: 0 });
  useEffect(() => {
    if (!sb || !isAdmin) return;
    const count = async () => {
      const [a, b, c] = await Promise.all([
        db.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", "review"),
        sb.auth.getSession().then(({ data: s }) => fetch("/api/requests?open=1", { headers: { authorization: `Bearer ${s.session?.access_token || ""}` }, cache: "no-store" })).then((r) => r.json()).catch(() => ({})),
        db.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", "split"),
      ]);
      setCounts({ inbox: a.count || 0, requests: (b as { count?: number }).count || 0, split: c.count || 0 });
    };
    // the badge counts read every waiting row: every 2 minutes, only while the admin tab is on screen (was every 30 s, always)
    let last = 0; const tick = () => { if (document.visibilityState === "visible" && Date.now() - last > 60_000) { last = Date.now(); void count(); } };
    void count(); last = Date.now(); const t = setInterval(tick, 120_000);
    const now = () => { last = Date.now(); void count(); };
    addEventListener("focus", tick); addEventListener("rw:inbox", now);
    return () => { clearInterval(t); removeEventListener("focus", tick); removeEventListener("rw:inbox", now); };
  }, [sb, isAdmin, tab]);
  useEffect(() => { if (!sb || !session) { setRole(undefined); return; } db.rpc("my_role").then(({ data }) => setRole((data as string | null) || null)); }, [sb, session]);
  useEffect(() => { if (role && !allowed(role, tab)) setTab("inbox"); }, [role, tab, setTab]);

  if (!isConfigured || !sb) return <main className="wrap admin"><div className="panel"><h1 style={{ fontSize: "1.6rem" }}>Connect Supabase first</h1><p className="hint">Add the environment variables from the README, then reload.</p></div></main>;
  if (!session) return <Login />;
  const current = ALL.find(([k]) => k === tab)!;
  const groups = GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter(([k]) => allowed(role ?? null, k)) })).filter((g) => g.tabs.length);
  const badge = (k: Tab) => { const n = k === "inbox" ? counts.inbox + counts.requests + (allowed(role ?? null, "sources") ? counts.split : 0) : 0; return n > 0 ? <span className="nav-badge" aria-label={`${n} waiting`}>{n > 99 ? "99+" : n}</span> : null; };
  return (
    <main className="wrap admin">
      <Activity />
      <div className="admin-top"><h1>Admin</h1>
        <span className="hint admin-who">{session.user.email}{role && role !== "owner" ? ` · ${role[0].toUpperCase()}${role.slice(1)}` : ""}<button className="btn btn-sm" onClick={() => sb.auth.signOut()}>Sign out</button></span></div>
      {isAdmin === false ? (
        <div className="panel"><div className="msg err">This account isn’t on the Rewind team.</div><p className="hint">If you were added, make sure you signed in with the same email the owner added. Otherwise, ask the owner to add you on the Team page.</p></div>
      ) : isAdmin === null ? <p className="hint">Checking access…</p> : (
        <div className="admin-grid">
          <nav className="admin-nav" aria-label="Admin sections">
            {groups.map((g) => <div key={g.name} className="an-group"><span className="an-head">{g.name}</span>
              {g.tabs.map(([k, l]) => <button key={k} aria-current={tab === k} onClick={() => setTab(k)}><span>{l}</span>{badge(k)}</button>)}</div>)}
          </nav>
          {/* phones: one tidy menu instead of a sideways strip of tabs */}
          <div className="admin-pick select"><select aria-label="Admin section" value={tab} onChange={(e) => setTab(e.target.value as Tab)}>
            {groups.map((g) => <optgroup key={g.name} label={g.name}>{g.tabs.map(([k, l]) => { const n = k === "inbox" ? counts.inbox + counts.requests + (allowed(role ?? null, "sources") ? counts.split : 0) : 0; return <option key={k} value={k}>{l}{n ? ` (${n})` : ""}</option>; })}</optgroup>)}
          </select></div>
          <section className="admin-main" aria-labelledby="admin-title">
            <header className="admin-head"><h2 id="admin-title">{current[1]}</h2><p className="hint">{current[2]}</p></header>
            {tab === "inbox" ? <InboxHub role={role || ""} /> : tab === "students" ? <Students /> : tab === "searches" ? <Searches /> : tab === "notify" ? <Notify /> : tab === "team" ? <Team role={role || ""} myEmail={session.user.email || ""} /> : tab === "sources" ? <Sources /> : tab === "upload" ? <AddPapers />
              : tab === "manage" ? <Manager /> : <CatalogHub />}
          </section>
        </div>
      )}
    </main>
  );
}

function Login() {
  const sb = supabase()!;
  return <main className="si-page"><SignInFlow sb={sb} admin redirect="/admin" /></main>;
}
