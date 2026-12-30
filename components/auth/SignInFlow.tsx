"use client";
// Sign in / create account, one step at a time (like Google or Duolingo): Google first, or an email → then exactly the
// next thing that email needs — its password, "use Google", or a name + password for a new account. Email codes
// (confirm, sign in, password reset) and "set a new password" live here too. Used on /account and on /admin.
import { useEffect, useRef, useState } from "react";
import type { AuthClient } from "@/lib/authClient";
import GoogleSignIn from "../GoogleSignIn";
import { SITE_KEY, Turnstile } from "../Turnstile";
import "./auth.css";
import Dither from "../sky/Dither";
import Scene from "../Scene";
import { setStepBack } from "../ClientBits";
import { toast } from "../StatusBox";
import { sfx } from "@/lib/sound";
import type { auth } from "@/lib/authClient";

type Step = "start" | "password" | "create" | "google" | "forgot" | "code" | "reset";
type Lang = "en" | "hi";
const T = {
  en: {
    startT: "Sign in", startS: "to continue to Rewind", upT: "Sign in or create an account", upS: "One email for both. Free, and only takes a moment.",
    newHere: "New to Rewind?", haveAcc: "Already have an account?", toUp: "Create account", toIn: "Sign in",
    adminT: "Sign in to Rewind admin", adminS: "Use the account the owner added to the team.",
    sideT: "Your papers, on every device", side: ["Papers you save stay on your phone and laptop", "Revi writes the answer key for any paper", "Papers you upload count on the leaderboard"],
    google: "Continue with Google", or: "or", email: "Email address", cont: "Continue",
    pwT: "Welcome back", pwS: "Enter your password.", pass: "Password", show: "Show", hide: "Hide", forgot: "Forgot password?", signin: "Sign in", link: "Email me a sign-in code instead",
    newT: "Create your account", newS: "Just your name and a password.", name: "Your name", newPass: "Create a password", create: "Create account",
    gT: "This account uses Google", gS: "You signed up with Google — continue with it to get in.", orPw: "Set a password instead",
    fgT: "Reset your password", chgT: "Change your password", fgS: "We'll email you a code to choose a new one.", send: "Send code", cancel: "Cancel",
    chkT: "Check your email", chkS: "Enter the 6-digit code we just sent.", codeL: "6-digit code", verify: "Continue", openMail: (p: string) => `Open ${p}`, resend: "Resend code", resendIn: (s: number) => `Resend in ${s}s`, resent: "New code sent.", spam: "Not there? Check Updates, Promotions or Spam.",
    rsT: "Choose a new password", rsS: "Make it something you'll remember.", save: "Save and sign in", saved: "Password changed",
    change: "Change", back: "Back", weak: "Weak", okay: "Okay", strong: "Strong", hint8: "At least 8 characters",
    fine: "We never share your email.",
    err: { creds: "That password isn't right. Try again or reset it.", exists: "This email already has an account — sign in instead.", confirm: "Confirm your email first — check your inbox.", short: "Use at least 8 characters.", rate: "Too many tries. Wait a minute and try again.", email: "Enter a valid email address.", name: "Tell us your name.", generic: "Something went wrong. Please try again.", busy: "Rewind is busy right now. Please try again in a little while.", cap: "Just a second — finishing a quick security check. Tap again.",
      badCode: "That code isn't right. Check the email and try again.", expired: "That code has expired. Tap Resend code for a new one.", tries: "Too many wrong codes. Wait a while, then ask for a new one." },
  },
  hi: {
    startT: "साइन इन करें", startS: "Rewind पर जारी रखने के लिए", upT: "साइन इन करें या अकाउंट बनाएँ", upS: "दोनों के लिए एक ही ईमेल। मुफ़्त, बस कुछ ही पल में।",
    newHere: "Rewind पर नए हैं?", haveAcc: "पहले से अकाउंट है?", toUp: "अकाउंट बनाएँ", toIn: "साइन इन",
    adminT: "Rewind एडमिन में साइन इन", adminS: "वही अकाउंट इस्तेमाल करें जो ओनर ने टीम में जोड़ा है।",
    sideT: "आपके पेपर, हर डिवाइस पर", side: ["सेव किए पेपर फ़ोन और लैपटॉप दोनों पर", "Revi किसी भी पेपर की उत्तर कुंजी लिखता है", "आपके अपलोड किए पेपर लीडरबोर्ड पर गिने जाते हैं"],
    google: "Google से जारी रखें", or: "या", email: "ईमेल पता", cont: "आगे बढ़ें",
    pwT: "फिर से स्वागत है", pwS: "साइन इन के लिए पासवर्ड डालें।", pass: "पासवर्ड", show: "दिखाएँ", hide: "छिपाएँ", forgot: "पासवर्ड भूल गए?", signin: "साइन इन", link: "इसकी जगह साइन-इन कोड ईमेल करें",
    newT: "अपना अकाउंट बनाएँ", newS: "बस आपका नाम और एक पासवर्ड।", name: "आपका नाम", newPass: "पासवर्ड बनाएँ", create: "अकाउंट बनाएँ",
    gT: "यह अकाउंट Google से है", gS: "आपने Google से साइन अप किया था — उसी से जारी रखें।", orPw: "इसकी जगह पासवर्ड बनाएँ",
    fgT: "पासवर्ड रीसेट करें", chgT: "पासवर्ड बदलें", fgS: "नया पासवर्ड चुनने का कोड हम ईमेल करेंगे।", send: "कोड भेजें", cancel: "रद्द करें",
    chkT: "अपना ईमेल देखें", chkS: "अभी भेजा गया 6 अंकों का कोड डालें।", codeL: "6 अंकों का कोड", verify: "आगे बढ़ें", openMail: (p: string) => `${p} खोलें`, resend: "कोड फिर भेजें", resendIn: (s: number) => `${s} सेकंड में फिर भेजें`, resent: "नया कोड भेज दिया।", spam: "नहीं मिला? अपडेट, प्रमोशन या स्पैम देखें।",
    rsT: "नया पासवर्ड चुनें", rsS: "ऐसा रखें जो आपको याद रहे।", save: "सेव करके साइन इन करें", saved: "पासवर्ड बदल गया",
    change: "बदलें", back: "वापस", weak: "कमज़ोर", okay: "ठीक", strong: "मज़बूत", hint8: "कम से कम 8 अक्षर",
    fine: "आपका ईमेल किसी से शेयर नहीं होता।",
    err: { creds: "पासवर्ड सही नहीं है। फिर कोशिश करें या रीसेट करें।", exists: "इस ईमेल से अकाउंट पहले से है — साइन इन करें।", confirm: "पहले ईमेल कन्फ़र्म करें — इनबॉक्स देखें।", short: "कम से कम 8 अक्षर रखें।", rate: "बहुत बार कोशिश हुई। एक मिनट रुककर फिर करें।", email: "सही ईमेल पता डालें।", name: "अपना नाम बताएँ।", generic: "कुछ गड़बड़ हुई। फिर से कोशिश करें।", busy: "Rewind अभी व्यस्त है। थोड़ी देर बाद फिर कोशिश करें।", cap: "एक सेकंड — सुरक्षा जाँच पूरी हो रही है। फिर से टैप करें।",
      badCode: "यह कोड सही नहीं है। ईमेल देखकर फिर डालें।", expired: "यह कोड पुराना हो गया। नया कोड मँगाएँ।", tries: "बहुत बार गलत कोड डाला गया। थोड़ी देर बाद नया कोड मँगाएँ।" },
  },
};

// phones often drop this page while the student is in their mail app: the code screen is remembered for as long as a code works
const SENT = "rw-code", SENT_MS = 10 * 60_000;
const forget = () => { try { localStorage.removeItem(SENT); } catch { /* private mode */ } };

function strength(p: string) { let s = 0; if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++; return p ? Math.min(3, Math.max(1, Math.ceil(s / 1.7))) : 0; }
const MAIL: Array<[RegExp, string, string]> = [[/@(gmail|googlemail)\.com$/i, "Gmail", "https://mail.google.com/mail/u/0/#search/rewind"], [/@(outlook|hotmail|live)\./i, "Outlook", "https://outlook.live.com/mail/"], [/@yahoo\./i, "Yahoo Mail", "https://mail.yahoo.com/"]];

export default function SignInFlow({ sb, lang = "en", google = true, redirect = "/account", admin = false, reset = false, intent: startIntent = "signin", change, onEdgeMsg, onDone }: {
  sb: AuthClient; lang?: Lang; google?: boolean; redirect?: string; admin?: boolean; reset?: boolean; intent?: "signin" | "signup";
  change?: string; // a signed-in student changing their password: their email, straight to "send a code"
  onEdgeMsg?: string; onDone?: () => void;
}) {
  const t = T[lang] || T.en;
  const [step, setStep] = useState<Step>(reset ? "reset" : change ? "forgot" : "start");
  const [intent, setIntent] = useState<"signin" | "signup">(admin ? "signin" : startIntent); // only changes the wording: the email decides the path
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [email, setEmail] = useState(change || ""); const [name, setName] = useState(""); const [pass, setPass] = useState(""); const [code, setCode] = useState(""); const [codeOk, setCodeOk] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>(onEdgeMsg || ""); const [ok, setOk] = useState(""); const [shake, setShake] = useState(0);
  const [cap, setCap] = useState(""); const [capKey, setCapKey] = useState(0);
  const [sentKind, setSentKind] = useState<"signup" | "magic" | "reset">("magic"); const [wait, setWait] = useState(0);
  const field = useRef<HTMLInputElement | null>(null); const passRef = useRef<HTMLInputElement | null>(null);
  type At = "email" | "pass" | "name" | "code" | "";
  const [at, setAt] = useState<At>(""); // which field the error belongs to: it shows right under that field

  useEffect(() => { if (reset) setStep("reset"); }, [reset]);
  useEffect(() => { // back from the mail app on a page that had to reload: straight to the code screen
    if (admin || change || reset) return;
    try {
      const s = JSON.parse(localStorage.getItem(SENT) || "null") as { email: string; kind: "signup" | "magic" | "reset"; at: number } | null; const ago = Date.now() - (s?.at || 0);
      if (s && ago < SENT_MS) { setEmail(s.email); setSentKind(s.kind); setWait(Math.max(0, 60 - Math.floor(ago / 1000))); setStep("code"); } else forget();
    } catch { /* private mode */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // computers only: the next field is ready to type in. On phones the keyboard opens only when the student taps a field.
  const finePointer = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches;
  useEffect(() => { if (!finePointer()) return; const id = setTimeout(() => field.current?.focus({ preventScroll: true }), 220); return () => clearTimeout(id); }, [step]);
  useEffect(() => { if (wait <= 0) return; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);

  const here = () => `${window.location.origin}${redirect}`;
  const capOpt = cap ? { captchaToken: cap } : {};
  const go = (s: Step, back = false) => { setDir(back ? "back" : "fwd"); setErr(""); setAt(""); setOk(""); setStep(s); forget(); };
  const remember = (kind: "signup" | "magic" | "reset") => { if (admin || change) return; try { localStorage.setItem(SENT, JSON.stringify({ email: email.trim(), kind, at: Date.now() })); } catch { /* private mode */ } };
  const sent = (k: "signup" | "magic" | "reset") => { setSentKind(k); setCode(""); setCodeOk(false); setWait(60); go("code"); remember(k); };
  // no back arrow inside the card: the header's Back steps back through the flow (forgot → password → email), then leaves
  const prev: Partial<Record<Step, Step>> = change ? { code: "forgot" } : { password: "start", create: "start", google: "start", forgot: "password", code: "start" };
  useEffect(() => { const to = prev[step]; setStepBack(to ? () => { go(to, true); return true; } : null); return () => setStepBack(null); }); // eslint-disable-line react-hooks/exhaustive-deps
  // a wrong answer: the field itself turns red and shakes, the phone buzzes briefly (Android), and the message sits under it
  const fail = (m: string, where?: At) => {
    const w: At = where ?? (m === t.err.creds || m === t.err.short ? "pass" : m === t.err.email ? "email" : m === t.err.name ? "name" : m === t.err.badCode || m === t.err.expired || m === t.err.tries ? "code" : "");
    setErr(m); setAt(w); setShake((n) => n + 1);
    sfx("wrong");
    const el = w === "pass" ? (passRef.current || field.current) : w ? field.current : null;
    (w === "code" ? el?.parentElement : el)?.animate?.([{ transform: "translateX(0)" }, { transform: "translateX(-9px)" }, { transform: "translateX(8px)" }, { transform: "translateX(-6px)" }, { transform: "translateX(4px)" }, { transform: "translateX(0)" }], { duration: 380, easing: "ease-out" });
    if (w && finePointer()) el?.focus({ preventScroll: true });
  };
  const clear = () => { if (err) { setErr(""); setAt(""); } };
  const fieldErr = (w: At) => (at === w && err ? <span className="si-ferr" role="alert">{err}</span> : null);
  const friendly = (m: string) => {
    const s = m.toLowerCase();
    if (s.includes("invalid login")) return t.err.creds;
    if (s.includes("invalid code")) return t.err.badCode;
    if (s.includes("code expired")) return t.err.expired;
    if (s.includes("wrong codes")) return t.err.tries;
    if (s.includes("tomorrow") || s.includes("wait a minute")) return lang === "hi" ? (s.includes("tomorrow") ? "आज बहुत कोड माँगे गए। कल फिर कोशिश करें या Google से जारी रखें।" : "नया कोड माँगने से पहले एक मिनट रुकें।") : m;
    if (s.includes("already registered") || s.includes("already exists")) return t.err.exists;
    if (s.includes("not confirmed")) return t.err.confirm;
    if (s.includes("at least") || s.includes("password should")) return t.err.short;
    if (s.includes("rate") || s.includes("too many") || s.includes("seconds")) return t.err.rate;
    if (s.includes("captcha")) return t.err.cap;
    if (s.includes("invalid") && s.includes("email")) return t.err.email;
    if (s.includes("busy") || s.includes("exceeded") || s.includes("limit")) return t.err.busy;
    // our own plain sentences pass through; anything technical (error codes, links, SQL) never reaches the screen
    return m && !/_ERROR|https?:|sql|\bd1\b|exception|undefined|null/i.test(m) && m.length < 160 ? m : t.err.generic;
  };
  const run = async (fn: () => Promise<void>, needsCap = true) => {
    if (busy) return;
    if (needsCap && SITE_KEY && !cap) return fail(t.err.cap);
    setBusy(true); setErr(""); setOk("");
    try { await fn(); } catch (e) { fail(friendly((e as Error).message)); }
    setBusy(false); if (needsCap) setCapKey((k) => k + 1);
  };

  const submitEmail = (e: React.FormEvent) => { e.preventDefault(); const em = email.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return fail(t.err.email); run(async () => {
    const r = await fetch("/api/account/lookup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: em }) });
    if (r.status === 429) throw new Error("rate");
    const d = (await r.json().catch(() => ({}))) as { exists?: boolean; password?: boolean; google?: boolean };
    if (!r.ok) { go("password"); return; } // can't tell: ask for the password; "email me a link" still works
    go(!d.exists ? (admin ? "password" : "create") : d.password ? "password" : d.google ? "google" : "password");
  }, false); };
  const signIn = (e: React.FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass, options: capOpt });
    if (error && /not confirmed/i.test(error.message)) return sent("signup"); // the right password: a code to confirm the email is on its way
    if (error) throw error;
  }); };
  const signUp = (e: React.FormEvent) => { e.preventDefault(); if (!name.trim()) return fail(t.err.name); if (pass.length < 8) return fail(t.err.short); run(async () => {
    const { data, error } = await sb.auth.signUp({ email: email.trim(), password: pass, options: { data: { full_name: name.trim() }, emailRedirectTo: here(), ...capOpt } });
    if (error) throw error;
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error("already registered");
    if (!data.session) sent("signup");
  }); };
  const magic = () => run(async () => { const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: here(), shouldCreateUser: !admin, ...capOpt } }); if (error) throw error; sent("magic"); });
  const forgot = (e: React.FormEvent) => { e.preventDefault(); run(async () => { const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: here(), ...capOpt }); if (error) throw error; sent("reset"); }); };
  // the code from the email: a password-reset code goes on to "choose a new password"; the others sign in
  // the right code: the six boxes glow, slide into one and turn into a tick, then the page moves on (HOLD ms)
  const HOLD = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 250 : 1100;
  const verify = (c: string) => run(async () => {
    const type = sentKind === "reset" ? "recovery" : sentKind === "signup" ? "signup" : "magiclink";
    const { error } = await (sb.auth as unknown as typeof auth).verifyOtp({ email: email.trim(), token: c, type, options: { hold: HOLD } });
    if (error) { setCode(""); throw error; }
    forget(); setCodeOk(true); sfx("ok");
    if (type === "recovery") setTimeout(() => { setCodeOk(false); setPass(""); go("reset"); }, HOLD);
  }, false);
  const setNew = (e: React.FormEvent) => { e.preventDefault(); if (pass.length < 8) return fail(t.err.short); run(async () => { const { error } = await sb.auth.updateUser({ password: pass }); if (error) throw error; history.replaceState(null, "", redirect); toast({ text: t.saved, kind: "ok" }); onDone?.(); }, false); };
  const resend = () => run(async () => {
    const r = sentKind === "signup" ? await sb.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: here(), ...capOpt } })
      : sentKind === "reset" ? await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: here(), ...capOpt })
      : await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: here(), shouldCreateUser: !admin, ...capOpt } });
    if (r.error) throw r.error; setCode(""); setOk(t.resent); setWait(60); remember(sentKind);
  });

  const s = strength(pass);
  // one slim line that fills as the password gets stronger, with a single word beside it
  const meterEl = (
    <span className={`si-meter lv${pass ? s : 0}`} aria-live="polite">
      <span className="si-track"><i /></span>
      <small>{pass ? [t.weak, t.weak, t.okay, t.strong][s] : t.hint8}</small>
    </span>
  );
  const mail = MAIL.find(([re]) => re.test(email));
  const chip = change ? <span className="si-chip"><span className="si-chip-av" aria-hidden>{(email[0] || "?").toUpperCase()}</span><span className="si-chip-mail">{email}</span></span> : (
    <button type="button" className="si-chip" onClick={() => { setPass(""); setCode(""); go("start", true); }} aria-label={`${email} — ${t.change}`}>
      <span className="si-chip-av" aria-hidden>{(email[0] || "?").toUpperCase()}</span><span className="si-chip-mail">{email}</span><span className="si-chip-x">{t.change}</span>
    </button>
  );
  // six boxes over one real input: typing, pasting a whole code (even with spaces) and phone autofill all work; the 6th digit sends it
  const codeBox = (
    <label className={`si-code ${at === "code" ? "bad" : ""} ${codeOk ? "ok" : busy && code.length === 6 ? "wait" : ""}`}>
      <input ref={field} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" value={code} readOnly={busy || codeOk} aria-label={t.codeL} aria-invalid={at === "code"}
        onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); clear(); if (v.length === 6) verify(v); }} />
      <span className="si-cells" aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ "--k": 2.5 - i, "--d": `${i * 45}ms` } as React.CSSProperties} className={i === Math.min(code.length, 5) ? "at" : ""}>{code[i] && <b className={i === code.length - 1 && !codeOk ? "new" : undefined}>{code[i]}</b>}</i>)}</span>
      {codeOk && <span className="si-tick" role="status" aria-label="✓"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>}
      {fieldErr("code")}
    </label>
  );
  const passInput = (label: string, auto: string, meter: boolean) => (
    <label className="si-field">
      <input ref={(el) => { field.current = el; passRef.current = el; }} className={at === "pass" ? "bad" : ""} type={showPass ? "text" : "password"} required minLength={meter ? 8 : undefined} autoComplete={auto} value={pass} onChange={(e) => { setPass(e.target.value); clear(); }} placeholder=" " aria-invalid={at === "pass"} />
      <span className="si-label">{label}</span>
      <button type="button" className="si-eye" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? t.hide : t.show}>
        {showPass ? <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.7 9.7 0 0 1 12 5c5 0 9 5 9 7a10 10 0 0 1-2.6 3.6M6.6 6.6C4.4 8 3 10.3 3 12c0 2 4 7 9 7a9 9 0 0 0 4.2-1" /></svg>
          : <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 12c0-2 4-7 9-7s9 5 9 7-4 7-9 7-9-5-9-7z" /><circle cx="12" cy="12" r="2.6" /></svg>}
      </button>
      {meter && meterEl}
      {fieldErr("pass")}
    </label>
  );
  const primary = (label: string) => <button className="si-btn" disabled={busy} type="submit">{busy ? <span className="si-spin" aria-label="…" /> : label}</button>;

  let body: React.ReactNode;
  if (step === "start") body = (<>
    <h1>{admin ? t.adminT : intent === "signup" ? t.upT : t.startT}</h1><p className="si-sub">{admin ? t.adminS : intent === "signup" ? t.upS : t.startS}</p>
    {google && <div className="si-google"><GoogleSignIn sb={sb} lang={lang} onError={(m) => fail(friendly(m))}
      fallback={<button className="si-btn si-btn-g" type="button" onClick={() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } })}>{G}{t.google}</button>} /></div>}
    {google && <div className="si-or"><span>{t.or}</span></div>}
    <form onSubmit={submitEmail} className="si-form" noValidate>
      <label className="si-field">
        <input ref={field} className={at === "email" ? "bad" : ""} type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => { setEmail(e.target.value); clear(); }} placeholder=" " aria-invalid={at === "email"} />
        <span className="si-label">{t.email}</span>{fieldErr("email")}
      </label>
      {primary(t.cont)}
    </form>
    {!admin && <p className="si-switch">{intent === "signup" ? t.haveAcc : t.newHere}{" "}
      <button type="button" className="si-link" onClick={() => { setIntent(intent === "signup" ? "signin" : "signup"); setErr(""); setAt(""); }}>{intent === "signup" ? t.toIn : t.toUp}</button></p>}
  </>);
  else if (step === "password") body = (<>
    <h1>{t.pwT}</h1><p className="si-sub">{t.pwS}</p>{chip}
    <form onSubmit={signIn} className="si-form">
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      {passInput(t.pass, "current-password", false)}
      <button type="button" className="si-link si-right" onClick={() => go("forgot")}>{t.forgot}</button>
      {primary(t.signin)}
    </form>
    <button type="button" className="si-ghost" disabled={busy} onClick={magic}>{t.link}</button>
  </>);
  else if (step === "create") body = (<>
    <h1>{t.newT}</h1><p className="si-sub">{t.newS}</p>{chip}
    <form onSubmit={signUp} className="si-form">
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <label className="si-field"><input ref={field} className={at === "name" ? "bad" : ""} required autoComplete="name" maxLength={60} value={name} onChange={(e) => { setName(e.target.value); clear(); }} placeholder=" " /><span className="si-label">{t.name}</span>{fieldErr("name")}</label>
      <label className="si-field">
        <input ref={passRef} className={at === "pass" ? "bad" : ""} type={showPass ? "text" : "password"} required minLength={8} autoComplete="new-password" value={pass} onChange={(e) => { setPass(e.target.value); clear(); }} placeholder=" " />
        <span className="si-label">{t.newPass}</span>
        <button type="button" className="si-eye" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? t.hide : t.show}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 12c0-2 4-7 9-7s9 5 9 7-4 7-9 7-9-5-9-7z" /><circle cx="12" cy="12" r="2.6" /></svg></button>
        {meterEl}
        {fieldErr("pass")}
      </label>
      {primary(t.create)}
    </form>
    <p className="si-fine">{t.fine}</p>
  </>);
  else if (step === "google") body = (<>
    <h1>{t.gT}</h1><p className="si-sub">{t.gS}</p>{chip}
    <div className="si-google"><GoogleSignIn sb={sb} lang={lang} onError={(m) => fail(friendly(m))} fallback={<button className="si-btn si-btn-g" type="button" onClick={() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } })}>{G}{t.google}</button>} /></div>
    <button type="button" className="si-ghost" onClick={() => go("forgot")}>{t.orPw}</button>
  </>);
  else if (step === "forgot") body = (<>
    <h1>{change ? t.chgT : t.fgT}</h1><p className="si-sub">{t.fgS}</p>{chip}
    <form onSubmit={forgot} className="si-form">{primary(t.send)}</form>
    {change && <button type="button" className="si-link" onClick={onDone}>{t.cancel}</button>}
  </>);
  else if (step === "code") body = (<>
    <h1>{t.chkT}</h1><p className="si-sub">{t.chkS}</p>{chip}
    <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6) verify(code); else fail(t.err.badCode, "code"); }} className="si-form" noValidate>{codeBox}{primary(t.verify)}</form>
    {mail && <a className="si-ghost" href={mail[2]} target="_blank" rel="noopener">{t.openMail(mail[1])}</a>}
    <button type="button" className="si-link" disabled={busy || wait > 0} onClick={resend}>{wait > 0 ? t.resendIn(wait) : t.resend}</button>
    <p className="si-fine">{t.spam}</p>
    {/* a Gmail address can skip the code: Google confirms it in one tap */}
    {google && sentKind === "signup" && mail?.[1] === "Gmail" && <>
      <div className="si-or"><span>{t.or}</span></div>
      <div className="si-google"><GoogleSignIn sb={sb} lang={lang} onStart={forget} onError={(m) => fail(friendly(m))} fallback={<button className="si-btn si-btn-g" type="button" onClick={() => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } })}>{G}{t.google}</button>} /></div>
    </>}
  </>);
  else body = (<>
    <h1>{t.rsT}</h1><p className="si-sub">{t.rsS}</p>
    <form onSubmit={setNew} className="si-form">{passInput(t.newPass, "new-password", true)}{primary(t.save)}</form>
  </>);

  return (
    <div className={`si ${admin ? "si-admin" : ""}`}>
      {/* the brand side, in the hero's yellow: what an account gives you */}
      {!admin && <aside className={`si-side${step === "start" ? "" : " past"}`}>
        <Dither base={0.05} bloom={0.5} bx={0.9} by={1.05} sx={0.7} sy={0.45} />
        <Scene d="door" size={220} />
        <h2>{t.sideT}</h2>
        <ul>{t.side.map((x) => <li key={x}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>{x}</li>)}</ul>
      </aside>}
      <section className="si-card">
        {admin && <span className="si-logo sm"><svg viewBox="0 0 40 40" width="36" height="36"><rect x="5.5" y="5.5" width="32" height="32" rx="9" fill="#16181D" /><rect x="2" y="2" width="32" height="32" rx="9" fill="#FFD43B" stroke="#16181D" strokeWidth="2.6" /><path d="M17.5 12 11.5 18l6 6M25.5 12l-6 6 6 6" fill="none" stroke="#16181D" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></span>}
        <div key={step} className={`si-step ${dir}`}>{body}</div>
        {err && !at && <p key={shake} className="si-err" role="alert">{err}</p>}
        {ok && <p className="si-ok" role="status">{ok}</p>}
        {step !== "reset" && <Turnstile action="auth" appearance="interaction-only" onToken={setCap} resetKey={capKey} className="si-ts" />}
      </section>
    </div>
  );
}

const G = <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-8z" /><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9z" /><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4z" /></svg>;
