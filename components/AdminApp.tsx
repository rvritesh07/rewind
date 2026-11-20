"use client";
import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, isConfigured } from "@/lib/supabase";
import Catalog from "./admin/Catalog";
import { Inbox, Sources } from "./admin/Crawler";
import SmartUpload from "./SmartUpload";
import CombinedUpload from "./admin/CombinedUpload";
import Requests from "./admin/Requests";
import Searches from "./admin/Searches";
import Notify from "./admin/Notify";
import Team from "./admin/Team";
import GoogleSignIn from "./GoogleSignIn";
import { Turnstile } from "./Turnstile";
import { Categories, Importer, Manager, Notes, Uploader } from "./admin/Sections";

// The admin sections, grouped the way the work happens: what needs you now, the papers themselves, the structure of
// the site, and what students look for. Each tab has its own address (/admin?tab=…) so refresh and Back work.
const GROUPS = [
  { name: "Needs you", tabs: [["inbox", "Inbox", "Papers that couldn’t be filed on their own. Check the details, then approve or reject."], ["requests", "Requests", "Papers students asked for with the “Can’t find your paper?” form."]] },
  { name: "Papers", tabs: [["upload", "Upload papers", "Add new papers — let the AI read them, or upload official PDFs as they are."], ["manage", "Manage papers", "Find any paper on the site to fix its details, hide it or delete it."], ["sources", "Auto-fetch", "Official websites the site checks every day for new papers."]] },
  { name: "Site structure", tabs: [["catalog", "Catalog", "Boards, universities and exams → their classes and courses → subjects."], ["categories", "Categories", "The main groups students browse by, like School Boards or Govt Jobs."], ["notes", "Year notes", "Explain a missing year to students, e.g. “Exam cancelled because of COVID-19”."], ["import", "Import", "Add many boards, courses or subjects at once from a spreadsheet."]] },
  { name: "Students", tabs: [["notify", "Notifications", "Send a short announcement to students' phones — everyone, or one university or course."]] },
  { name: "Insights", tabs: [["searches", "Searches", "What students type into search — and what found nothing."]] },
  { name: "Team", tabs: [["team", "Team", "Who else can work here, with what role — and what everyone did."]] },
] as const;
type Tab = (typeof GROUPS)[number]["tabs"][number][0];
const ALL = (GROUPS as unknown as { tabs: [Tab, string, string][] }[]).flatMap((g) => g.tabs);
const isTab = (t: string | null): t is Tab => ALL.some(([k]) => k === t);
// what each team role sees (owner and admin see everything)
const LIMITED: Record<string, Tab[]> = { uploader: ["inbox", "requests", "upload"], reviewer: ["inbox", "requests"] };
const allowed = (role: string | null, t: Tab) => !!role && (!LIMITED[role] || LIMITED[role].includes(t));

export default function AdminApp() {
  const sb = supabase();
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null | undefined>(undefined); // undefined = checking
  const isAdmin = role === undefined ? null : !!role;
  const [tab, setTabState] = useState<Tab>("inbox");
  // the tab lives in the address: refresh keeps it, Back goes to the previous tab
  useEffect(() => {
    const read = () => { const t = new URLSearchParams(location.search).get("tab"); setTabState(isTab(t) ? t : "inbox"); };
    read(); addEventListener("popstate", read); return () => removeEventListener("popstate", read);
  }, []);
  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    const u = new URL(location.href); u.search = t === "inbox" ? "" : `?tab=${t}`;
    if (u.href !== location.href) history.pushState(null, "", u);
    window.scrollTo({ top: 0 });
  }, []);
  // admin is a work screen: the student site's menus, footer and bottom bar step aside (see .admin-on in CSS)
  useEffect(() => { document.documentElement.classList.add("admin-on"); return () => document.documentElement.classList.remove("admin-on"); }, []);
  // other parts of admin can send you to a tab ("Add it in the Catalog")
  useEffect(() => { const go = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (isTab(t)) setTab(t); }; addEventListener("rw:admin-tab", go); return () => removeEventListener("rw:admin-tab", go); }, [setTab]);
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);
  const [counts, setCounts] = useState<{ inbox: number; requests: number }>({ inbox: 0, requests: 0 });
  useEffect(() => {
    if (!sb || !isAdmin) return;
    const count = async () => {
      const [a, b] = await Promise.all([
        sb.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", "review"),
        sb.from("paper_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
      ]);
      setCounts({ inbox: a.count || 0, requests: b.count || 0 });
    };
    count(); const t = setInterval(count, 30_000);
    addEventListener("focus", count); addEventListener("rw:inbox", count);
    return () => { clearInterval(t); removeEventListener("focus", count); removeEventListener("rw:inbox", count); };
  }, [sb, isAdmin, tab]);
  useEffect(() => { if (!sb || !session) { setRole(undefined); return; } sb.rpc("my_role").then(({ data }) => setRole((data as string | null) || null)); }, [sb, session]);
  useEffect(() => { if (role && !allowed(role, tab)) setTab("inbox"); }, [role, tab, setTab]);

  if (!isConfigured || !sb) return <main className="wrap admin"><div className="panel"><h1 style={{ fontSize: "1.6rem" }}>Connect Supabase first</h1><p className="hint">Add the environment variables from the README, then reload.</p></div></main>;
  if (!session) return <Login />;
  const current = ALL.find(([k]) => k === tab)!;
  const groups = GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter(([k]) => allowed(role ?? null, k)) })).filter((g) => g.tabs.length);
  const badge = (k: Tab) => { const n = k === "inbox" ? counts.inbox : k === "requests" ? counts.requests : 0; return n > 0 ? <span className="nav-badge" aria-label={`${n} waiting`}>{n > 99 ? "99+" : n}</span> : null; };
  return (
    <main className="wrap admin">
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
            {groups.map((g) => <optgroup key={g.name} label={g.name}>{g.tabs.map(([k, l]) => { const n = k === "inbox" ? counts.inbox : k === "requests" ? counts.requests : 0; return <option key={k} value={k}>{l}{n ? ` (${n})` : ""}</option>; })}</optgroup>)}
          </select></div>
          <section className="admin-main" aria-labelledby="admin-title">
            <header className="admin-head"><h2 id="admin-title">{current[1]}</h2><p className="hint">{current[2]}</p></header>
            {tab === "inbox" ? <Inbox /> : tab === "requests" ? <Requests /> : tab === "searches" ? <Searches /> : tab === "notify" ? <Notify /> : tab === "team" ? <Team role={role || ""} myEmail={session.user.email || ""} /> : tab === "sources" ? <Sources /> : tab === "upload" ? <UploadTab />
              : tab === "manage" ? <Manager /> : tab === "catalog" ? <Catalog /> : tab === "categories" ? <Categories /> : tab === "import" ? <Importer /> : <Notes />}
          </section>
        </div>
      )}
    </main>
  );
}

// Two ways to add papers, one at a time so it's clear which to use.
function UploadTab() {
  const [mode, setMode] = useState<"smart" | "bulk" | "combined">("smart");
  useEffect(() => { try { const m = localStorage.getItem("rw-admin-upload"); if (m === "bulk" || m === "smart" || m === "combined") setMode(m); } catch { /* private mode */ } }, []);
  const pick = (m: "smart" | "bulk" | "combined") => { setMode(m); try { localStorage.setItem("rw-admin-upload", m); } catch { /* ignore */ } };
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="up-modes" role="tablist" aria-label="Upload method">
        <button role="tab" aria-selected={mode === "smart"} onClick={() => pick("smart")}><b>Smart upload</b><span>The AI reads each paper and files it — for scans, photos and papers from other sites.</span></button>
        <button role="tab" aria-selected={mode === "bulk"} onClick={() => pick("bulk")}><b>Official PDFs (no AI)</b><span>Pick the board and class once, drop many PDFs or ZIPs, and they go live as they are.</span></button>
        <button role="tab" aria-selected={mode === "combined"} onClick={() => pick("combined")}><b>Combined PDF</b><span>One file with many papers inside (all subjects / semesters). Each paper is cut out and filed on its own.</span></button>
      </div>
      {mode === "smart" ? <div className="panel"><SmartUpload admin /></div> : mode === "combined" ? <CombinedUpload /> : <Uploader />}
    </div>
  );
}

function Login() {
  const sb = supabase()!;
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [cap, setCap] = useState(""); const [capKey, setCapKey] = useState(0);
  return (
    <main className="wrap admin" style={{ maxWidth: 440 }}>
      <form className="panel" style={{ display: "grid", gap: 14 }} onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(""); const { error } = await sb.auth.signInWithPassword({ email, password: pw, options: cap ? { captchaToken: cap } : {} }); setCapKey((k) => k + 1); if (error) setErr(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message); setBusy(false); }}>
        <h1 style={{ fontSize: "1.6rem" }}>Admin sign in</h1>
        {err && <div className="msg err" style={{ margin: 0 }}>{err}</div>}
        <GoogleSignIn sb={sb} lang="en" onError={setErr} fallback={<button className="btn" type="button" onClick={() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/admin` } })}>Continue with Google</button>} />
        <div className="ac-or"><span>or</span></div>
        <div className="field"><label htmlFor="a-email">Email</label><input id="a-email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
        <div className="field"><label htmlFor="a-pw">Password</label><input id="a-pw" className="input" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></div>
        <Turnstile action="admin" onToken={setCap} resetKey={capKey} />
        <button className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <button className="btn" type="button" disabled={busy || !email} onClick={async () => { setBusy(true); setErr(""); const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/admin`, shouldCreateUser: false, ...(cap ? { captchaToken: cap } : {}) } }); setCapKey((k) => k + 1); setErr(error ? error.message : "Check your inbox for a sign-in link."); setBusy(false); }}>Email me a sign-in link instead</button>
      </form>
    </main>
  );
}
