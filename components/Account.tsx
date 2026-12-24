"use client";
import { veil } from "./RouteVeil";
import { db } from "@/lib/db/client";
import SignInFlow from "./auth/SignInFlow";
// Sign up / sign in / forgot password / set a new password, and the signed-in profile.
// Email + password for everyone; Google and one-time email links when they are switched on.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SITE_KEY, Turnstile } from "./Turnstile";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import type { AuthUser as User } from "@/lib/authClient";
import { client } from "@/lib/authClient";
import { donateOn, PLUS_ON, SITE } from "@/lib/site";
import { usePlus } from "@/lib/plusClient";
import Prefs from "./Prefs";
import PlusOffer from "./PlusOffer";
import ShareButton from "./ShareButton";
import { SITE_SHARE } from "@/lib/share";
import type { Lang } from "@/lib/i18n";
import { startSync } from "@/lib/savedSync";
import { useSaved } from "./ClientBits";
import AccountSkeleton, { type Me } from "./AccountSkeleton";

type Mode = "signup" | "signin" | "forgot" | "reset" | "check" | "change";
const T = {
  en: {
    upT: "Create your free account", upS: "Save papers and find them on any device.",
    inT: "Welcome back", inS: "Sign in to see your saved papers.",
    fgT: "Reset your password", fgS: "Enter your email and we'll send you a link to set a new password.",
    rsT: "Set a new password", rsS: "Choose a password you'll remember.",
    tabUp: "Create account", tabIn: "Sign in",
    google: "Continue with Google", or: "or with email",
    name: "Your name", email: "Email", pass: "Password", newPass: "New password", show: "Show", hide: "Hide",
    passHint: "At least 8 characters", create: "Create free account", signin: "Sign in", forgot: "Forgot password?",
    send: "Send reset link", save: "Save new password", back: "← Back to sign in", link: "Email me a one-time sign-in link instead",
    checkT: "Check your inbox", checkS: (e: string) => `We sent a link to ${e}. Open it on this device to finish.`, resend: "Send it again", resent: "Sent again.",
    weak: "Weak", ok: "Okay", strong: "Strong",
    acct: "Your account", savedN: "saved papers", sharedN: "papers shared", askedN: "papers asked for", hi: "Hi", member: (d: string) => `Member since ${d}`, view: "View saved papers", out: "Sign out", edit: "Edit name", saveName: "Save", cancel: "Cancel",
    papers: (n: number) => `${n} saved`, done: "Password updated. You're signed in.",
    terms: "Free forever. We never share your email.",
    ups: "Papers you shared", upsNone: "You haven't shared a paper yet.", upNow: "Upload a paper →", live: "Live", review: "In review",
    recent: "Recently viewed", recentNone: "Papers you open will show up here.",
    danger: "Delete account", dangerS: "This removes your account and saved list for good. Papers you shared stay on Rewind, without your name.", typeDel: "Type DELETE to confirm", delBtn: "Delete my account", deleted: "Your account was deleted.",
    sureT: "Delete your account?", sureS: "This can't be undone. All the data linked to your account will be deleted.", sureYes: "Delete", keep: "Cancel",
    err: {
      creds: "Wrong email or password.", exists: "An account with this email already exists. Sign in instead.", confirm: "Please confirm your email first — check your inbox.",
      short: "Password must be at least 8 characters.", rate: "Too many tries. Please wait a minute and try again.", email: "Please enter a valid email.", generic: "Something went wrong. Please try again.",
    },
  },
  hi: {
    upT: "मुफ़्त अकाउंट बनाएँ", upS: "पेपर सेव करें और किसी भी डिवाइस पर पाएँ।",
    inT: "फिर से स्वागत है", inS: "सेव किए पेपर देखने के लिए साइन इन करें।",
    fgT: "पासवर्ड रीसेट करें", fgS: "अपना ईमेल डालें, हम नया पासवर्ड बनाने का लिंक भेजेंगे।",
    rsT: "नया पासवर्ड बनाएँ", rsS: "ऐसा पासवर्ड चुनें जो आपको याद रहे।",
    tabUp: "अकाउंट बनाएँ", tabIn: "साइन इन",
    google: "Google से जारी रखें", or: "या ईमेल से",
    name: "आपका नाम", email: "ईमेल", pass: "पासवर्ड", newPass: "नया पासवर्ड", show: "दिखाएँ", hide: "छिपाएँ",
    passHint: "कम से कम 8 अक्षर", create: "मुफ़्त अकाउंट बनाएँ", signin: "साइन इन", forgot: "पासवर्ड भूल गए?",
    send: "रीसेट लिंक भेजें", save: "नया पासवर्ड सेव करें", back: "← साइन इन पर वापस", link: "इसकी जगह एक बार का साइन-इन लिंक ईमेल करें",
    checkT: "इनबॉक्स देखें", checkS: (e: string) => `हमने ${e} पर लिंक भेजा है। इसी डिवाइस पर खोलें।`, resend: "फिर से भेजें", resent: "फिर से भेज दिया।",
    weak: "कमज़ोर", ok: "ठीक", strong: "मज़बूत",
    acct: "आपका खाता", savedN: "सेव किए पेपर", sharedN: "शेयर किए पेपर", askedN: "माँगे गए पेपर", hi: "नमस्ते", member: (d: string) => `${d} से सदस्य`, view: "सेव किए पेपर देखें", out: "साइन आउट", edit: "नाम बदलें", saveName: "सेव", cancel: "रद्द करें",
    papers: (n: number) => `${n} सेव`, done: "पासवर्ड बदल गया। आप साइन इन हैं।",
    terms: "हमेशा मुफ़्त। आपका ईमेल किसी से शेयर नहीं होता।",
    ups: "आपके शेयर किए पेपर", upsNone: "आपने अभी तक कोई पेपर शेयर नहीं किया।", upNow: "पेपर अपलोड करें →", live: "लाइव", review: "जाँच में",
    recent: "हाल में देखे गए", recentNone: "आप जो पेपर खोलेंगे, वो यहाँ दिखेंगे।",
    danger: "अकाउंट डिलीट करें", dangerS: "इससे आपका अकाउंट और सेव लिस्ट हमेशा के लिए हट जाएगी। आपके शेयर किए पेपर बिना नाम के रहेंगे।", typeDel: "कन्फ़र्म करने के लिए DELETE लिखें", delBtn: "मेरा अकाउंट डिलीट करें", deleted: "आपका अकाउंट डिलीट हो गया।",
    sureT: "अपना अकाउंट डिलीट करें?", sureS: "यह वापस नहीं हो सकता। आपके अकाउंट से जुड़ा सारा डेटा डिलीट हो जाएगा।", sureYes: "डिलीट करें", keep: "रद्द करें",
    err: {
      creds: "ईमेल या पासवर्ड गलत है।", exists: "इस ईमेल से अकाउंट पहले से है। साइन इन करें।", confirm: "पहले अपना ईमेल कन्फ़र्म करें — इनबॉक्स देखें।",
      short: "पासवर्ड कम से कम 8 अक्षर का हो।", rate: "बहुत बार कोशिश हुई। एक मिनट रुककर फिर करें।", email: "सही ईमेल डालें।", generic: "कुछ गड़बड़ हुई। फिर से कोशिश करें।",
    },
  },
};

const G = <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z"/></svg>;

function strength(p: string) { let s = 0; if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++; return p ? Math.min(3, Math.max(1, Math.ceil(s / 1.7))) : 0; }

export default function Account({ lang, google, mode: start, signedIn = false, me = null }: { lang: Lang; google: boolean; mode: "signup" | "signin"; signedIn?: boolean; me?: Me | null }) {
  const t = T[lang]; const sb = client; const router = useRouter();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [mode, setMode] = useState<Mode>(start);
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [pass, setPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [cap, setCap] = useState(""); const [capKey, setCapKey] = useState(0); // Turnstile token (single-use)
  const capOpt = cap ? { captchaToken: cap } : {};
  const [msg, setMsg] = useState<{ kind: "err" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false); const [newName, setNewName] = useState("");
  const [sentTo, setSentTo] = useState(""); const [sentKind, setSentKind] = useState<"signup" | "magic" | "reset">("signup");
  type Up = { id: string; subject: string; body: string; program: string; year: number; variant: string; published: boolean };
  const [ups, setUps] = useState<Up[] | null>(null); const [upsErr, setUpsErr] = useState(false); const [upsTry, setUpsTry] = useState(0);
  const saved = useSaved();
  const [delText, setDelText] = useState("");
  const [sure, setSure] = useState(false); // the second step: "Delete your account?" after typing DELETE
  const notSure = () => setSure(false);
  useEffect(() => { if (!sure) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setSure(false); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [sure]);
  const fresh = useRef(false); // a sign-in happened on this page
  // the papers you shared: last visit's list shows at once (kept in this browser), then the fresh one replaces it
  useEffect(() => {
    if (!user) return; const k = `rw_ups:${user.id}`;
    try { const c = JSON.parse(localStorage.getItem(k) || "null") as Up[] | null; if (c) setUps(c); } catch { /* private mode */ }
    setUpsErr(false);
    // failed with nothing kept: "couldn't load" and a retry, not "…" for ever
    const bad = () => setUps((x) => { if (x === null) setUpsErr(true); return x; });
    db.rpc("my_uploads").then(({ data, error }) => { if (error) return bad(); const v = (data || []) as Up[]; setUps(v); try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } }, bad);
  }, [sb, user, upsTry]);
  type Rq = { id: string; created_at: string; body: string; course: string | null; subject: string; year: string | null; status: string; paper_id: string | null; reason: string | null };
  const [reqs, setReqs] = useState<Rq[]>([]);
  const reqCall = async (init: RequestInit = {}) => { const tok = (await sb.auth.getSession())?.data.session?.access_token || ""; return fetch("/api/requests", { ...init, cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` } }); };
  // last visit's list shows at once (kept in this browser, like the shared papers), so the number and the section
  // don't pop in late and push the page down
  const reqKey = user ? `rw_reqs:${user.id}` : "";
  const keepReqs = (v: Rq[]) => { setReqs(v); try { localStorage.setItem(reqKey, JSON.stringify(v)); } catch { /* full or private */ } };
  useEffect(() => {
    if (!user) return;
    try { const c = JSON.parse(localStorage.getItem(reqKey) || "null") as Rq[] | null; if (c) setReqs(c); } catch { /* private mode */ }
    reqCall().then((r) => r.json()).then((d) => keepReqs((d.list || []) as Rq[])).catch(() => {});
  }, [sb, user]); // eslint-disable-line react-hooks/exhaustive-deps
  // remove one request (or all) from this list; the team still sees them. Put back if the server says no.
  const clearReqs = (ids: string[]) => { const before = reqs; keepReqs(reqs.filter((x) => !ids.includes(x.id)));
    reqCall({ method: "DELETE", body: JSON.stringify({ ids }) }).then((r) => { if (!r.ok) throw new Error(); }).catch(() => keepReqs(before)); };
  const plus = usePlus();

  useEffect(() => {
    startSync();
    sb.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_IN") { fresh.current = true; veil(); /* the loading screen covers the page before the account view can flash */ } setUser(s?.user ?? null); if (e === "PASSWORD_RECOVERY") setMode("reset"); });
    if (/type=recovery/.test(window.location.hash)) setMode("reset");
    return () => { sub.subscription.unsubscribe(); };
  }, [sb]);

  // ?next=/paper/… : after signing in, go back to where the student was (e.g. Revi on a paper page)
  // (kept for this tab in sessionStorage, so it also survives Google sign-in and email links opened here)
  const nextPath = () => {
    if (typeof window === "undefined") return "";
    let n = new URLSearchParams(window.location.search).get("next") || "";
    try { if (n) sessionStorage.setItem("rw-next", n); else n = sessionStorage.getItem("rw-next") || ""; } catch { /* private mode */ }
    return /^\/(?![\/\\])/.test(n) ? n : "";
  };
  const here = () => `${typeof window !== "undefined" ? window.location.origin : SITE.url}/account`;
  useEffect(() => { nextPath(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // just signed in (password, Google, or an email link): straight to where they were going, else the home page.
  // Opening this page while already signed in still shows the account.
  useEffect(() => { if (user && mode !== "reset" && mode !== "change") { const n = nextPath(); if (n || fresh.current) { fresh.current = false; try { sessionStorage.removeItem("rw-next"); } catch { /* ignore */ } router.replace(n || "/"); } } }, [user, mode, router]); // eslint-disable-line react-hooks/exhaustive-deps
  const friendly = (m: string) => {
    const s = m.toLowerCase();
    if (s.includes("invalid login")) return t.err.creds;
    if (s.includes("already registered") || s.includes("already exists")) return t.err.exists;
    if (s.includes("not confirmed")) return t.err.confirm;
    if (s.includes("at least") || s.includes("password should")) return t.err.short;
    if (s.includes("rate") || s.includes("too many") || s.includes("seconds")) return t.err.rate;
    if (s.includes("invalid") && s.includes("email")) return t.err.email;
    return m || t.err.generic;
  };
  const go = (m: Mode) => { setMode(m); setMsg(null); };
  const run = async (fn: () => Promise<void>, needsCap = false) => { if (needsCap && SITE_KEY && !cap) { setMsg({ kind: "err", text: lang === "hi" ? "कृपया पहले नीचे की जाँच पूरी करें।" : "Please finish the quick check below first." }); return; } setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg({ kind: "err", text: friendly((e as Error).message) }); } setBusy(false); if (needsCap) setCapKey((k) => k + 1); };

  const signUp = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    if (pass.length < 8) throw new Error("at least");
    const { data, error } = await sb.auth.signUp({ email: email.trim(), password: pass, options: { data: { full_name: name.trim() }, emailRedirectTo: here(), ...capOpt } });
    if (error) throw error;
    // app/api/auth answers an already-registered address with an empty identities list
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error("already registered");
    if (!data.session) { setSentTo(email.trim()); setSentKind("signup"); setMode("check"); }
  }, true); };
  const signIn = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass, options: capOpt }); if (error) throw error;
  }, true); };
  const magic = () => { if (!email.trim()) { setMsg({ kind: "err", text: t.err.email }); return; } run(async () => {
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: here(), shouldCreateUser: true, ...capOpt } }); if (error) throw error;
    setSentTo(email.trim()); setSentKind("magic"); setMode("check");
  }, true); };
  const forgot = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: here(), ...capOpt }); if (error) throw error;
    setSentTo(email.trim()); setSentKind("reset"); setMode("check");
  }, true); };
  const reset = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    if (pass.length < 8) throw new Error("at least");
    const { error } = await sb.auth.updateUser({ password: pass }); if (error) throw error;
    setPass(""); setMode("signin"); setMsg({ kind: "ok", text: t.done }); history.replaceState(null, "", "/account");
  }); };
  const resend = () => { run(async () => {
    const r = sentKind === "signup" ? await sb.auth.resend({ type: "signup", email: sentTo, options: { emailRedirectTo: here(), ...capOpt } })
      : sentKind === "reset" ? await sb.auth.resetPasswordForEmail(sentTo, { redirectTo: here(), ...capOpt })
      : await sb.auth.signInWithOtp({ email: sentTo, options: { emailRedirectTo: here(), ...capOpt } });
    if (r.error) throw r.error; setMsg({ kind: "ok", text: t.resent });
  }, true); };
  const withGoogle = () => { run(async () => { const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } }); if (error) throw error; }); };
  const saveName = () => { if (!newName.trim()) return; run(async () => {
    const { data, error } = await sb.auth.updateUser({ data: { full_name: newName.trim() } }); if (error) throw error;
    setUser(data.user); setEditing(false); router.refresh();
  }); };

  const deleteAccount = () => { if (delText !== "DELETE") return; setSure(false); run(async () => {
    const { data } = await sb.auth.getSession(); const token = data.session?.access_token;
    const r = await fetch("/api/account/delete", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "failed");
    await sb.auth.signOut(); setMode("signup"); setMsg({ kind: "ok", text: t.deleted });
  }); };

  const strong = strength(pass);
  const shownName = (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0] || "";
  const avatar = user?.user_metadata?.avatar_url as string | undefined;
  const since = user?.created_at ? new Date(user.created_at).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { month: "short", year: "numeric" }) : "";

  const passField = (label: string, auto: string) => (
    <label className="af"><span>{label}</span>
      <div className="af-pass"><input type={showPass ? "text" : "password"} required minLength={mode === "signin" ? undefined : 8} autoComplete={auto} value={pass} onChange={(e) => setPass(e.target.value)} />
        <button type="button" onClick={() => setShowPass((s) => !s)}>{showPass ? t.hide : t.show}</button></div>
      {mode !== "signin" && <div className={`af-meter s${strong}`} aria-hidden="true"><span className="m" /><span className="m" /><span className="m" /><small>{pass ? [t.weak, t.weak, t.ok, t.strong][strong] : t.passHint}</small></div>}
    </label>
  );

  // still checking: a signed-in visitor (the server's hint) sees the page's own outline, a signed-out one the sign-in
  // form straight away
  if (user === undefined && (signedIn || !sb)) return <AccountSkeleton me={me} />;

  if (user && mode !== "reset" && mode !== "change") return (
    <main className="wrap rw-page ac-pg">
      {/* same shape as the menu's profile row: one bordered card, picture, name, email, with the numbers on hairlines below */}
      <section className="ac-hero">
        <div className="ac-top">
          <span className={`ac-av${plus ? " plus" : ""}`}>{avatar ? <img src={avatar} alt="" referrerPolicy="no-referrer" /> : (shownName[0] || "?").toUpperCase()}</span>
          <div className="ac-id">
            {editing ? (
              <div className="ac-edit"><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t.name} aria-label={t.name} autoFocus maxLength={60} />
                <button className="btn btn-primary" disabled={busy} onClick={saveName}>{t.saveName}</button><button className="btn" onClick={() => setEditing(false)}>{t.cancel}</button></div>
            ) : (
              <h1><span className="ac-name">{shownName}</span><button className="ac-pen" aria-label={t.edit} title={t.edit} onClick={() => { setNewName(shownName); setEditing(true); }}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg></button>{plus && <span className="plus-chip">Plus</span>}</h1>
            )}
            <p className="ac-mail">{user.email}</p>
          </div>
        </div>
        <div className="rw-stats ac-stats">
          <Link className="rw-card" href="/saved"><b>{saved.ready ? saved.ids.length : "–"}</b><span>{t.savedN}</span></Link>
          <Link className="rw-card" href="/leaderboard"><b>{ups === null ? "–" : ups.length}</b><span>{t.sharedN}</span></Link>
          <Link className="rw-card" href="/request"><b>{reqs.length}</b><span>{t.askedN}</span></Link>
        </div>
      </section>
      {since && <p className="ac-since">{t.member(since)}</p>}
      {msg && <p className={`ac-msg ${msg.kind}`} role="status">{msg.text}</p>}

      <div className="ac-cols"><div className="ac-main">
      {/* folded by default so the page stays short; tap to open */}
      <details className="ac-card ac-sec ac-fold">
        <summary><h2>{t.ups}</h2>{ups === null ? <span className="ac-count sk" aria-hidden="true" /> : ups.length > 0 && <span className="ac-count">{ups.length}</span>}<i aria-hidden="true" /></summary>
        {ups === null ? (upsErr ? <p className="hint">{lang === "hi" ? "आपके पेपर लोड नहीं हुए।" : "Your papers didn't load."} <button type="button" className="up-link" onClick={() => setUpsTry((n) => n + 1)}>{lang === "hi" ? "फिर कोशिश करें" : "Try again"}</button></p> : <p className="hint">…</p>) : !ups.length ? <p className="ac-empty">{t.upsNone} <Link href="/upload">{t.upNow}</Link></p> : (
          <ul className="ac-list">{ups.map((u) => <li key={u.id}>{u.published ? <Link href={`/paper/${u.id}`} prefetch={false}><b>{u.subject} {u.year}</b><small>{u.body} · {u.variant}</small></Link> : <div><b>{u.subject} {u.year}</b><small>{u.body} · {u.variant}</small></div>}<span className={`ac-st ${u.published ? "on" : ""}`}>{u.published ? t.live : t.review}</span></li>)}</ul>
        )}
      </details>

      {/* hidden when there's nothing asked for; an added paper opens from here, a declined one says why */}
      {reqs.length > 0 && <details className="ac-card ac-sec ac-fold">
        <summary><h2>{lang === "hi" ? "आपके अनुरोध" : "Papers you asked for"}</h2><span className="ac-count">{reqs.length}</span><i aria-hidden="true" /></summary>
        <ul className="ac-list rq-list">{reqs.map((r) => {
          const title = [r.subject, r.year].filter(Boolean).join(" "), sub = <small>{[r.body, r.course].filter(Boolean).join(" · ")} · {new Date(r.created_at).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short" })}</small>;
          const open = r.status === "done" && r.paper_id;
          return <li key={r.id}>
            {open ? <Link href={`/paper/${r.paper_id}`} prefetch={false}><b>{title}</b>{sub}</Link>
              : <div><b>{title}</b>{sub}{r.status === "dismissed" && <p className="rq-why">{r.reason || (lang === "hi" ? "यह पेपर हमें कहीं नहीं मिला।" : "We couldn’t find this paper anywhere.")}</p>}</div>}
            <span className={`ac-st ${r.status === "done" ? "on" : r.status === "dismissed" ? "no" : ""}`}>{open ? (lang === "hi" ? "देखें" : "View") : r.status === "done" ? (lang === "hi" ? "जोड़ दिया" : "Added") : r.status === "dismissed" ? (lang === "hi" ? "नहीं मिला" : "Not found") : (lang === "hi" ? "ढूँढ रहे हैं" : "Looking")}</span>
            <button type="button" className="rq-x" aria-label={lang === "hi" ? `${title} हटाएँ` : `Remove ${title}`} onClick={() => clearReqs([r.id])}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </li>; })}</ul>
        {reqs.length > 1 && <button type="button" className="rq-clear" onClick={() => clearReqs(reqs.map((r) => r.id))}>{lang === "hi" ? "सब हटाएँ" : "Clear all"}</button>}
      </details>}

      {PLUS_ON && plus === null && <PlusOffer lang={lang} />}

      <details className="ac-card ac-sec ac-fold ac-danger">
        <summary>{t.danger}<i aria-hidden="true" /></summary>
        <p>{t.dangerS}</p>
        <label className="af"><span>{t.typeDel}</span><input value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" /></label>
        <button type="button" className="btn ac-del" disabled={busy || delText !== "DELETE"} onClick={() => setSure(true)}>{t.delBtn}</button>
      </details>
      </div>
      <aside className="ac-aside">
        <section className="ac-card ac-set"><h2>{lang === "hi" ? "सेटिंग्स" : "Settings"}</h2><div className="ac-prefs"><Prefs lang={lang} /></div></section>
        <nav className="ac-card ac-links" aria-label={lang === "hi" ? "और" : "More"}>
          <Link href="/saved">{lang === "hi" ? "सेव किए पेपर" : "Saved papers"}<i aria-hidden="true" /></Link>
          <Link href="/upload">{lang === "hi" ? "पेपर अपलोड करें" : "Upload a paper"}<i aria-hidden="true" /></Link>
          <Link href="/leaderboard">{lang === "hi" ? "लीडरबोर्ड" : "Leaderboard"}<i aria-hidden="true" /></Link>
          <Link href="/faq">{lang === "hi" ? "मदद और सवाल-जवाब" : "Help & FAQs"}<i aria-hidden="true" /></Link>
          <button type="button" className="ac-link-btn" onClick={() => { setMsg(null); setMode("change"); scrollTo(0, 0); }}>{lang === "hi" ? "पासवर्ड बदलें" : "Change password"}<i aria-hidden="true" /></button>
          <ShareButton data={SITE_SHARE} hi={lang === "hi"} className="ac-link-btn">{lang === "hi" ? "दोस्तों के साथ शेयर करें" : "Share Rewind with friends"}<i aria-hidden="true" /></ShareButton>
          {donateOn() && <Link href="/support">{lang === "hi" ? "Rewind को सपोर्ट करें" : "Support Rewind"}<i aria-hidden="true" /></Link>}
        </nav>
        {/* sign out: in the side column, well away from "Delete account" */}
        <button type="button" className="rw-btn line ac-out2" onClick={() => sb.auth.signOut()}>{t.out}</button>
      </aside></div>
      {sure && createPortal( // on the page itself, not inside the account column (which would hold it in place)
        <div className="acx-wrap" onClick={notSure}>
          <div className="acx" role="alertdialog" aria-modal="true" aria-labelledby="acx-h" aria-describedby="acx-p" onClick={(e) => e.stopPropagation()}>
            <h2 id="acx-h">{t.sureT}</h2>
            <p id="acx-p">{t.sureS}</p>
            <div className="acx-acts">
              <button type="button" className="acx-keep" onClick={notSure} autoFocus>{t.keep}</button>
              <button type="button" className="acx-del" disabled={busy} onClick={deleteAccount}>{t.sureYes}</button>
            </div>
          </div>
        </div>, document.body,
      )}
    </main>
  );

  if (!sb) return null;
  return (
    <main className="si-page">
      <SignInFlow sb={sb} lang={lang === "hi" ? "hi" : "en"} google={google} intent={start === "signup" ? "signup" : "signin"} reset={mode === "reset"} change={mode === "change" && user ? user.email : undefined} redirect="/account" onEdgeMsg={msg?.kind === "err" ? msg.text : undefined} onDone={() => setMode("signin")} />
    </main>
  );
}
