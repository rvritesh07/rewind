"use client";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, isConfigured } from "@/lib/supabase";
import Catalog from "./admin/Catalog";
import { Inbox, Sources } from "./admin/Crawler";
import SmartUpload from "./SmartUpload";
import Requests from "./admin/Requests";
import Searches from "./admin/Searches";
import { Turnstile } from "./Turnstile";
import { Categories, Importer, Manager, Notes, Uploader } from "./admin/Sections";

const TABS = [["inbox", "Inbox"], ["requests", "Requests"], ["searches", "Searches"], ["sources", "Auto-fetch"], ["upload", "Upload papers"], ["manage", "Manage papers"], ["catalog", "Catalog"], ["categories", "Categories"], ["import", "Import"], ["notes", "Year notes"]] as const;
type Tab = (typeof TABS)[number][0];

export default function AdminApp() {
  const sb = supabase();
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("inbox");
  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [sb]);
  const [toReview, setToReview] = useState(0);
  useEffect(() => {
    if (!sb || !isAdmin) return;
    const count = () => sb.from("crawl_items").select("id", { count: "exact", head: true }).eq("status", "review").then(({ count: c }) => setToReview(c || 0));
    count(); const t = setInterval(count, 30_000);
    window.addEventListener("focus", count); window.addEventListener("rw:inbox", count);
    return () => { clearInterval(t); window.removeEventListener("focus", count); window.removeEventListener("rw:inbox", count); };
  }, [sb, isAdmin, tab]);
  useEffect(() => { if (!sb || !session) { setIsAdmin(null); return; } sb.rpc("is_admin").then(({ data }) => setIsAdmin(Boolean(data))); }, [sb, session]);

  if (!isConfigured || !sb) return <main className="wrap admin"><div className="panel"><h1 style={{ fontSize: "1.6rem" }}>Connect Supabase first</h1><p className="hint">Add the environment variables from the README, then reload.</p></div></main>;
  if (!session) return <Login />;
  return (
    <main className="wrap admin">
      <div className="sec-head"><h1 style={{ fontSize: "clamp(1.6rem,4vw,2.2rem)" }}>Admin</h1>
        <span className="hint" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>{session.user.email}<button className="btn btn-sm" onClick={() => sb.auth.signOut()}>Sign out</button></span></div>
      {isAdmin === false ? (
        <div className="panel"><div className="msg err">This account doesn’t have admin access.</div><p className="hint">Admin rights are granted in the database (see the README). Student accounts can only sync saved papers.</p></div>
      ) : isAdmin === null ? <p className="hint">Checking access…</p> : (
        <div className="admin-grid">
          <nav className="admin-nav" aria-label="Admin sections">{TABS.map(([k, l]) => <button key={k} aria-current={tab === k} onClick={() => setTab(k)}>{l}{k === "inbox" && toReview > 0 && <span className="nav-badge" aria-label={`${toReview} papers to review`}>{toReview > 99 ? "99+" : toReview}</span>}</button>)}</nav>
          <div>{tab === "inbox" ? <Inbox /> : tab === "requests" ? <Requests /> : tab === "searches" ? <Searches /> : tab === "sources" ? <Sources /> : tab === "upload" ? <div style={{ display: "grid", gap: 16 }}><SmartUpload admin /><details className="panel" open><summary style={{ cursor: "pointer" }}><b>Manual upload — no AI</b> <span className="hint">— best for official board papers (CBSE ZIPs etc.): pick board and class once, drop the files, and they go live as they are</span></summary><div style={{ marginTop: 12 }}><Uploader /></div></details></div> : tab === "manage" ? <Manager /> : tab === "catalog" ? <Catalog /> : tab === "categories" ? <Categories /> : tab === "import" ? <Importer /> : <Notes />}</div>
        </div>
      )}
    </main>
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
        <div className="field"><label htmlFor="a-email">Email</label><input id="a-email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
        <div className="field"><label htmlFor="a-pw">Password</label><input id="a-pw" className="input" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></div>
        <Turnstile action="admin" onToken={setCap} resetKey={capKey} />
        <button className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <button className="btn" type="button" disabled={busy || !email} onClick={async () => { setBusy(true); setErr(""); const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/admin`, shouldCreateUser: false, ...(cap ? { captchaToken: cap } : {}) } }); setCapKey((k) => k + 1); setErr(error ? error.message : "Check your inbox for a sign-in link."); setBusy(false); }}>Email me a sign-in link instead</button>
      </form>
    </main>
  );
}
