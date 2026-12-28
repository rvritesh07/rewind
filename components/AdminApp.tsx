"use client";
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useState } from "react";
import type { AuthSession as Session } from "@/lib/authClient";
import { client } from "@/lib/authClient";
import { Sources } from "./admin/Crawler";
import { AddPapers, CatalogHub, InboxHub } from "./admin/Hubs";
import Activity from "./admin/Activity";
import Searches from "./admin/Searches";
import Notify from "./admin/Notify";
import Emails from "./admin/Emails";
import Blog from "./admin/Blog";
import Team from "./admin/Team";
import Students from "./admin/Students";
import SignInFlow from "./auth/SignInFlow";
import { Manager } from "./admin/Sections";
import "./admin/admin.css";

// The admin sections, grouped the way the work happens: what needs you now, the papers themselves, the structure of
// the site, and what students look for. Each tab has its own address (/admin?tab=…) so refresh and Back work.
const GROUPS = [
  { name: "Needs you", tabs: [["inbox", "Inbox", "Everything that needs a person: papers to check, combined PDFs, students' requests and failures."]] },
  { name: "Papers", tabs: [["upload", "Add papers", "One place for every upload. Rewind works out the rest."], ["manage", "Manage papers", "Find any paper on the site to fix its details, hide it or delete it."], ["sources", "Auto-fetch", "Official websites Rewind checks every day."]] },
  { name: "Site", tabs: [["catalog", "Catalog", "Boards, universities and exams with their courses and subjects; categories, year notes and imports."], ["blog", "Blog", "Articles for students. Each goes live by itself on its day; tap one to read, change or publish it."]] },
  { name: "Students", tabs: [["students", "Students & Plus", "Every account, whether it's on Plus, and what it paid. Owner and admins only."], ["notify", "Notifications", "Send a short announcement to students' phones: everyone, or one university or course."], ["emails", "Emails", "One email to every account, each Sunday at 5:30 pm. Tap one to send, move or delete it."], ["searches", "Insights", "What students type into search, and what found nothing."]] },
  { name: "Team", tabs: [["team", "Team", "Who else can work here, with what role, and what everyone did."]] },
] as const;
// older addresses (/admin?tab=split …) open their new home
// one line icon per section (24px grid, drawn with the current text colour)
const ICON: Record<string, string> = {
  inbox: "M4 13h4l1.5 3h5L16 13h4M5.5 6h13L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z",
  upload: "M12 16V5m0 0-4 4m4-4 4 4M5 19h14",
  manage: "M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7 0v4h4M9 13h6M9 17h4",
  sources: "M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4",
  catalog: "M4 7l8-4 8 4-8 4zm0 5 8 4 8-4M4 17l8 4 8-4",
  blog: "M4 20h16M6 16l1-4L16 3l3 3-9 9z",
  students: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6m1-16a3.5 3.5 0 0 1 0 7m2 3c2.3.6 4 2.8 4 5.4",
  notify: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zm4 4h4",
  emails: "M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm-.6.8 8.6 6.7 8.6-6.7",
  searches: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zm5-2 4 4",
  team: "M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6z",
};
const Icon = ({ k }: { k: string }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[k]} /></svg>;
const MOVED: Record<string, [string, string]> = { split: ["inbox", "split"], requests: ["inbox", "requests"], categories: ["catalog", "categories"], notes: ["catalog", "notes"], import: ["catalog", "import"] };
type Tab = (typeof GROUPS)[number]["tabs"][number][0];
const ALL = (GROUPS as unknown as { tabs: [Tab, string, string][] }[]).flatMap((g) => g.tabs);
const isTab = (t: string | null): t is Tab => ALL.some(([k]) => k === t);
// what each team role sees (owner and admin see everything)
const LIMITED: Record<string, Tab[]> = { uploader: ["inbox", "upload"], reviewer: ["inbox"], writer: ["blog"] };
const allowed = (role: string | null, t: Tab) => !!role && (!LIMITED[role] || LIMITED[role].includes(t));

export default function AdminApp() {
  const sb = client;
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
   
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);
  const [counts, setCounts] = useState<{ inbox: number; requests: number; split: number; held: number }>({ inbox: 0, requests: 0, split: 0, held: 0 });
  useEffect(() => {
    if (!isAdmin) return;
    const count = async () => {
      if (role === "writer") return; // nothing waits for a writer
      const [a, b, c, d] = await Promise.all([
        db.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", "review"),
        sb.auth.getSession().then(({ data: s }) => fetch("/api/requests?open=1", { headers: { authorization: `Bearer ${s.session?.access_token || ""}` }, cache: "no-store" })).then((r) => r.json()).catch(() => ({})),
        db.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", "split"),
        sb.auth.getSession().then(({ data: s }) => fetch("/api/admin/blog?held=1", { headers: { authorization: `Bearer ${s.session?.access_token || ""}` }, cache: "no-store" })).then((r) => r.json()).catch(() => ({})),
      ]);
      setCounts({ inbox: a.count || 0, requests: (b as { count?: number }).count || 0, split: c.count || 0, held: (d as { held?: number }).held || 0 });
    };
    // the badge counts read every waiting row: every 2 minutes, only while the admin tab is on screen (was every 30 s, always)
    let last = 0; const tick = () => { if (document.visibilityState === "visible" && Date.now() - last > 60_000) { last = Date.now(); void count(); } };
    void count(); last = Date.now(); const t = setInterval(tick, 120_000);
    const now = () => { last = Date.now(); void count(); };
    addEventListener("focus", tick); addEventListener("rw:inbox", now);
    return () => { clearInterval(t); removeEventListener("focus", tick); removeEventListener("rw:inbox", now); };
  }, [sb, isAdmin, tab, role]);
  useEffect(() => { if (!session) { setRole(undefined); return; } db.rpc("my_role").then(({ data }) => setRole((data as string | null) || null)); }, [sb, session]);
  useEffect(() => { if (role && !allowed(role, tab)) setTab(LIMITED[role][0]); }, [role, tab, setTab]);

  if (!session) return <Login />;
  const current = ALL.find(([k]) => k === tab)!;
  const groups = GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter(([k]) => allowed(role ?? null, k)) })).filter((g) => g.tabs.length);
  const waiting = (k: Tab) => (k === "inbox" ? counts.inbox + counts.requests + (allowed(role ?? null, "sources") ? counts.split : 0) : k === "blog" ? counts.held : 0);
  // a plain number, not a red badge: how many things wait in that section
  const badge = (k: Tab) => { const n = waiting(k); return n > 0 ? <span className="an-n" aria-label={`${n} waiting`}>{n > 999 ? "999+" : n.toLocaleString("en-IN")}</span> : null; };
  const who = session.user.email || "";
  return (
    <main className="wrap admin adm">
      <Activity />
      {isAdmin === false ? (
        <div className="adm-alone"><div className="panel"><div className="msg err">This account isn’t on the Rewind team.</div><p className="hint">If you were added, make sure you signed in with the same email the owner added. Otherwise, ask the owner to add you on the Team page.</p>
          <button className="btn btn-sm" onClick={() => { void fetch("/api/admin/pass", { method: "DELETE" }); void sb.auth.signOut(); }}>Sign out</button></div></div>
      ) : isAdmin === null ? <p className="hint adm-alone">Checking access…</p> : (
        <div className="admin-grid">
          <aside className="adm-side">
            <div className="adm-me"><span className="adm-av" aria-hidden="true">{(who[0] || "?").toUpperCase()}</span>
              <span className="adm-who"><b>Admin</b><small title={who}>{who}{role && role !== "owner" ? ` · ${role[0].toUpperCase()}${role.slice(1)}` : ""}</small></span></div>
            <nav className="admin-nav" aria-label="Admin sections">
              {groups.map((g) => <div key={g.name} className="an-group"><span className="an-head">{g.name}</span>
                {g.tabs.map(([k, l]) => <button key={k} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)}><Icon k={k} /><span>{l}</span>{badge(k)}</button>)}</div>)}
            </nav>
            <div className="adm-foot">
              <a className="btn btn-sm btn-ghost" href="/">Back to the site</a>
              <button className="btn btn-sm btn-ghost" onClick={() => { void fetch("/api/admin/pass", { method: "DELETE" }); void sb.auth.signOut(); }}>Sign out</button>
            </div>
          </aside>
          {/* phones: one tidy menu instead of a sideways strip of tabs */}
          <div className="admin-pick select"><select aria-label="Admin section" value={tab} onChange={(e) => setTab(e.target.value as Tab)}>
            {groups.map((g) => <optgroup key={g.name} label={g.name}>{g.tabs.map(([k, l]) => { const n = waiting(k); return <option key={k} value={k}>{l}{n ? ` (${n})` : ""}</option>; })}</optgroup>)}
          </select></div>
          <section className="admin-main" aria-labelledby="admin-title">
            <header className="admin-head"><h1 id="admin-title">{current[1]}</h1><p>{current[2]}</p></header>
            {tab === "inbox" ? <InboxHub role={role || ""} /> : tab === "students" ? <Students /> : tab === "searches" ? <Searches /> : tab === "notify" ? <Notify /> : tab === "emails" ? <Emails /> : tab === "blog" ? <Blog /> : tab === "team" ? <Team role={role || ""} myEmail={who} /> : tab === "sources" ? <Sources /> : tab === "upload" ? <AddPapers />
              : tab === "manage" ? <Manager /> : <CatalogHub />}
          </section>
        </div>
      )}
    </main>
  );
}

function Login() {
  const sb = client;
  return <main className="si-page"><SignInFlow sb={sb} admin redirect="/admin" /></main>;
}
