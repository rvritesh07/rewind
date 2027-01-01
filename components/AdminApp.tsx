"use client";
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthSession as Session } from "@/lib/authClient";
import { bye } from "./RouteVeil";
import { client } from "@/lib/authClient";
import { Sources } from "./admin/Crawler";
import { AddPapers, CatalogHub, InboxHub } from "./admin/Hubs";
import Activity from "./admin/Activity";
import Analytics from "./admin/Analytics";
import Home from "./admin/Home";
import Jump from "./admin/Jump";
import Requests from "./admin/Requests";
import Feedback from "./admin/Feedback";
import type { HomeNumbers } from "@/lib/stats";
import { authHeader } from "./feedbackSend";
import Notify from "./admin/Notify";
import Emails from "./admin/Emails";
import Blog from "./admin/Blog";
import Team from "./admin/Team";
import Students from "./admin/Students";
import SignInFlow from "./auth/SignInFlow";
import { Manager } from "./admin/Sections";
import "./admin/admin.css";

// The admin sections, in the five places the work happens. On a computer they're all in the side menu; on a phone the
// places are the bottom bar and their sections a row on top. Each has its own address (/admin?tab=…) for refresh and Back.
const GROUPS = [
  { name: "Home", tabs: [["home", "Home", ""], ["stats", "Analytics", "Who comes, what they take, and what they do next."]] },
  { name: "Students", tabs: [["students", "Students & Plus", "Every account, whether it's on Plus, and what it paid."], ["requests", "Requests", "Papers students asked for."], ["feedback", "Feedback", "Ratings, problems to fix and kind words."]] },
  { name: "Reach", tabs: [["blog", "Blog", "Articles go live by themselves on their day."], ["notify", "Notifications", "A short message to students' phones."], ["emails", "Emails", "One email to every account, Sundays and Wednesdays at 5:30 pm. New ones write themselves."]] },
  { name: "Papers", tabs: [["upload", "Add papers", "One place for every upload. Rewind works out the rest."], ["inbox", "Papers to check", "Sent in by students, or found by Auto-fetch and not certain."], ["manage", "Manage papers", "Find any paper to fix its details, hide it or delete it."], ["sources", "Auto-fetch", "Official websites Rewind checks every day."], ["catalog", "Catalog", "Boards, universities and exams, with their courses and subjects."]] },
  { name: "Team", tabs: [["team", "Team", "Who else can work here, and what everyone did."]] },
] as const;
// one line icon per section (24px grid, drawn with the current text colour)
const ICON: Record<string, string> = {
  home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z",
  stats: "M5 20V11m7 9V4m7 16v-6",
  requests: "M4 5h16v11H9l-5 4zM9 9h6M9 12h4",
  feedback: "M12 3.5l2.6 5.3 5.9.85-4.25 4.15 1 5.85L12 16.9l-5.25 2.75 1-5.85L3.5 9.65l5.9-.85z",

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
const PLACE: Record<string, string> = { Home: "home", Students: "students", Reach: "notify", Papers: "manage" }; // the bottom bar's icons
const Icon = ({ k }: { k: string }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[k]} /></svg>;
// older addresses open their new home
const MOVED: Record<string, [string, string]> = { split: ["inbox", "split"], searches: ["stats", "searches"], categories: ["catalog", "categories"], notes: ["catalog", "notes"], import: ["catalog", "import"] };
type Tab = (typeof GROUPS)[number]["tabs"][number][0];
const ALL = (GROUPS as unknown as { tabs: [Tab, string, string][] }[]).flatMap((g) => g.tabs);
const isTab = (t: string | null): t is Tab => ALL.some(([k]) => k === t);
// what each team role sees (owner and admin see everything)
const LIMITED: Record<string, Tab[]> = { uploader: ["upload", "inbox", "requests"], reviewer: ["inbox", "requests"], writer: ["blog"] };
// pages inside a section that "Search or go to" also finds
const INSIDE: [string, string][] = [["stats?view=audience", "Analytics: where visitors come from"], ["stats?view=papers", "Analytics: papers students want"], ["stats?view=money", "Analytics: download limit and money"], ["stats?view=searches", "Analytics: searches"], ["inbox?view=split", "Combined PDFs"], ["inbox?view=dupes", "Duplicate papers"], ["inbox?view=failed", "Papers that failed"], ["catalog?view=categories", "Categories"], ["catalog?view=notes", "Year notes"], ["catalog?view=import", "Import a list"]];
const allowed = (role: string | null, t: Tab) => !!role && (!LIMITED[role] || LIMITED[role].includes(t));

export default function AdminApp() {
  const sb = client;
  const [session, setSession] = useState<Session | null>(null);
  const [offline, setOffline] = useState(false); // couldn't ask: not the same as "not on the team"
  const [role, setRole] = useState<string | null | undefined>(undefined); // undefined = checking
  const isAdmin = role === undefined ? null : !!role;
  const [tab, setTabState] = useState<Tab>("home"); const [visit, setVisit] = useState(0); // a new visit opens a section afresh
  // the tab lives in the address: refresh keeps it, Back goes to the previous tab
  useEffect(() => {
    const read = () => { const u = new URL(location.href), t = u.searchParams.get("tab"), v = u.searchParams.get("view");
      const [to, view] = t === "inbox" && (v === "requests" || v === "feedback") ? [v, ""] : (t && MOVED[t]) || [t, null];
      if (view !== null) { u.search = `?tab=${to}${view ? `&view=${view}` : ""}`; history.replaceState(null, "", u); }
      setTabState(isTab(to) ? to : "home"); };
    read(); addEventListener("popstate", read); return () => removeEventListener("popstate", read);
  }, []);
  /** to: a section, with what it opens on ("stats?view=money", "students?q=asha") */
  const go = useCallback((to: string) => {
    const [t, q] = to.split("?"); if (!isTab(t)) return;
    const u = new URL(location.href); u.search = t === "home" ? "" : `?tab=${t}${q ? `&${q}` : ""}`;
    if (u.href !== location.href) history.pushState(null, "", u);
    setTabState(t); setVisit((n) => n + 1); window.scrollTo({ top: 0 });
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
  useEffect(() => { const go2 = go; const on = (e: Event) => { go2((e as CustomEvent<string>).detail); }; addEventListener("rw:admin-tab", on); return () => removeEventListener("rw:admin-tab", on); }, [go]);
  useEffect(() => {
   
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);
  const [home, setHome] = useState<HomeNumbers | null>(null);
  useEffect(() => {
    if (!isAdmin || role === "writer") return; // nothing waits for a writer
    try { localStorage.setItem("rw_team", "1"); } catch { /* private mode */ } // the team's own visits aren't counted (lib/track)
    // one small request for every number in the menu: on opening, when something is handled, and every 2 minutes while on screen
    let last = 0; const count = () => { last = Date.now(); void authHeader().then((h) => fetch("/api/admin/stats?home=1", { headers: { ...h, "x-quiet": "1" }, cache: "no-store" })).then((r) => (r.ok ? r.json() : Promise.reject())).then(setHome).catch(() => {}); };
    const tick = () => { if (document.visibilityState === "visible" && Date.now() - last > 60_000) count(); };
    let soon = 0; const now = () => { clearTimeout(soon); soon = window.setTimeout(count, 400); }; // several things handled at once: one count
    count(); const t = setInterval(tick, 120_000); addEventListener("focus", tick); addEventListener("rw:inbox", now);
    return () => { clearInterval(t); clearTimeout(soon); removeEventListener("focus", tick); removeEventListener("rw:inbox", now); };
  }, [isAdmin, role]);
  useEffect(() => { if (!session) { setRole(undefined); return; } setOffline(false); db.rpc("my_role").then(({ data, error }) => (error ? setOffline(true) : setRole((data as string | null) || null))); }, [sb, session]);
  useEffect(() => { if (role && !allowed(role, tab)) go(LIMITED[role][0]); }, [role, tab, go]);
  // phones: keep the open section in sight in its row
  const subs = useRef<HTMLDivElement>(null);
  useEffect(() => { const s = subs.current, on = s?.querySelector<HTMLElement>("[aria-selected=true]"); if (s && on) s.scrollLeft = on.offsetLeft - s.offsetLeft - (s.clientWidth - on.offsetWidth) / 2; }, [role, tab, home]); // home: its counts widen the row

  if (!session) return <Login />;
  const current = ALL.find(([k]) => k === tab)!;
  const groups = GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter(([k]) => allowed(role ?? null, k)) })).filter((g) => g.tabs.length);
  const need = home?.need, waiting = (k: Tab) => (k === "inbox" ? need?.uploads : k === "requests" ? need?.requests : k === "feedback" ? need?.feedback : k === "blog" ? need?.held : 0) || 0; // what a person is waiting for
  const out = () => { try { localStorage.removeItem("rw_team"); } catch { /* fine */ } void fetch("/api/admin/pass", { method: "DELETE" }); bye(); };
  const here = groups.find((g) => g.tabs.some(([k]) => k === tab)), bar = groups.filter((g) => g.name !== "Team");
  // a plain number, not a red badge: how many things wait in that section
  const badge = (k: Tab) => { const n = waiting(k); return n > 0 ? <span className="an-n" aria-label={`${n} waiting`}>{n > 999 ? "999+" : n.toLocaleString("en-IN")}</span> : null; };
  const who = session.user.email || "";
  const places: [string, string][] = [...groups.flatMap((g) => g.tabs.map(([k, l]) => [k, l] as [string, string])), ...INSIDE.filter(([to]) => allowed(role ?? null, to.split("?")[0] as Tab))];
  return (
    <main className="wrap admin adm">
      <Activity />
      {isAdmin === false ? (
        <div className="adm-alone"><div className="panel"><div className="msg err">This account isn’t on the Rewind team.</div><p className="hint">If you were added, make sure you signed in with the same email the owner added. Otherwise, ask the owner to add you on the Team page.</p>
          <button className="btn btn-sm" onClick={out}>Sign out</button></div></div>
      ) : isAdmin === null ? <p className="hint adm-alone">{offline ? <>No connection. <button className="btn btn-sm" onClick={() => location.reload()}>Try again</button></> : "Checking access…"}</p> : (
        <div className="admin-grid">
          <aside className="adm-side">
            <div className="adm-me"><span className="adm-av" aria-hidden="true">{(who[0] || "?").toUpperCase()}</span>
              <span className="adm-who"><b>Admin</b><small title={who}>{who}{role && role !== "owner" ? ` · ${role[0].toUpperCase()}${role.slice(1)}` : ""}</small></span></div>
            {places.length > 3 && <Jump places={places} go={go} people={allowed(role ?? null, "students")} papers={allowed(role ?? null, "manage")} />}
            <nav className="admin-nav" aria-label="Admin sections">
              {groups.map((g) => <div key={g.name} className="an-group">{g.name !== "Home" && g.name !== "Team" && <span className="an-head">{g.name}</span>}
                {g.tabs.map(([k, l]) => <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}><Icon k={k} /><span>{l}</span>{badge(k)}</button>)}</div>)}
            </nav>
            <div className="adm-foot">
              <a className="btn btn-sm btn-ghost" href="/">Back to the site</a>
              <button className="btn btn-sm btn-ghost" onClick={out}>Sign out</button>
            </div>
          </aside>
          {/* phones: the places in a bottom bar, the sections of this place in a row on top */}
          <div className="adm-top">
            <div className="adm-subs" ref={subs} role="tablist" aria-label={here?.name}>{here?.tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)}>{l}{badge(k)}</button>)}</div>
            {places.length > 3 && <Jump places={places} go={go} people={allowed(role ?? null, "students")} papers={allowed(role ?? null, "manage")} />}
          </div>
          {bar.length > 1 && <nav className="adm-bar" aria-label="Admin">{bar.map((g) => { const n = g.tabs.reduce((a, [k]) => a + waiting(k), 0); return <button key={g.name} type="button" aria-current={here === g ? "page" : undefined} onClick={() => go(g.tabs[0][0])}><Icon k={PLACE[g.name]} /><span>{g.name}</span>{n > 0 && <i aria-label={`${n} waiting`} />}</button>; })}</nav>}
          <section className="admin-main" aria-labelledby="admin-title">
            <header className={`admin-head${tab === "home" ? " sr" : ""}`}><h1 id="admin-title">{current[1]}</h1>{current[2] && <p>{current[2]}</p>}</header>
            <div className="adm-page" key={`${tab}-${visit}`}>
            {tab === "home" ? <Home data={home} go={go} name={(session.user.user_metadata?.full_name || "").split(" ")[0]} signOut={out} /> : tab === "stats" ? <Analytics go={go} /> : tab === "requests" ? <Requests /> : tab === "feedback" ? <Feedback />
              : tab === "inbox" ? <InboxHub role={role || ""} /> : tab === "students" ? <Students /> : tab === "notify" ? <Notify /> : tab === "emails" ? <Emails /> : tab === "blog" ? <Blog /> : tab === "team" ? <Team role={role || ""} myEmail={who} /> : tab === "sources" ? <Sources /> : tab === "upload" ? <AddPapers />
              : tab === "manage" ? <Manager /> : <CatalogHub />}
            </div>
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
