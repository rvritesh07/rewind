// The browser half of Rewind's own sign-in (server: app/api/auth). It answers the same calls the old sign-in client
// did — getSession, onAuthStateChange, signInWithPassword, signUp, signInWithOtp, resetPasswordForEmail, resend,
// updateUser, signInWithIdToken, signOut, plus verifyOtp for the 6-digit email codes — so the sign-in screens and the rest of the site work unchanged.
// It also: signs in from an email link (?rw_auth=…), and turns a session from the old service into a Rewind one once.

type Meta = { full_name?: string; avatar_url?: string };
export type AuthUser = { id: string; email: string; email_confirmed_at: string | null; created_at?: string; user_metadata: Meta; identities?: { provider: string }[] };
export type AuthSession = { access_token: string; expires_at: number; user: AuthUser };
type Event = "INITIAL_SESSION" | "SIGNED_IN" | "SIGNED_OUT" | "TOKEN_REFRESHED" | "USER_UPDATED" | "PASSWORD_RECOVERY";
type Cb = (e: Event, s: AuthSession | null) => void;
type Err = { message: string; status?: number } | null;

const KEY = "rw-session";
const OLD = "sb-eupclkbqfiwuqregmhfa-auth-token"; // the old service's saved session
let current: AuthSession | null | undefined; // undefined = not read yet
const subs = new Set<Cb>();
let ready: Promise<void> | null = null; let firstEvent: Event = "INITIAL_SESSION";

const read = (): AuthSession | null => {
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null") as AuthSession | null; return s && s.expires_at > Date.now() / 1000 + 60 ? s : null; } catch { return null; }
};
function set(s: AuthSession | null, e: Event) {
  current = s;
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  for (const cb of subs) { try { cb(e, s); } catch { /* a listener's own problem */ } }
}
// A suspended account (lib/bans): the server says until when, the session is dropped and components/Suspended.tsx
// covers the whole site. Kept on the device with the session's token, so "Check again" can ask if it was lifted.
const BAN = "rw-suspended";
export type Suspension = { until: string; token?: string };
export function suspension(): Suspension | null {
  try { const b = JSON.parse(localStorage.getItem(BAN) || "null") as Suspension | null; if (b && b.until > new Date().toISOString()) return b; localStorage.removeItem(BAN); } catch { /* private mode */ }
  return null;
}
function suspend(until: string, token?: string) {
  try { localStorage.setItem(BAN, JSON.stringify({ until, token })); } catch { /* private mode */ }
  if (current) set(null, "SIGNED_OUT");
  window.dispatchEvent(new Event("rw-suspended"));
}
/** "Continue without an account": the screen goes, the student stays signed out (signing in again shows it again). */
export function leaveSuspension() { try { localStorage.removeItem(BAN); } catch { /* private mode */ } }
/** "Check again": true when the suspension is over (lifted early, or its time is up). */
export async function recheckSuspension(): Promise<boolean> {
  const b = suspension(); if (!b) return true;
  if (!b.token) return false; // suspended while signing in: no session to ask about; the screen ends when `until` passes
  const r = await call("check", {}, b.token);
  if (r.error?.status === 403 || (r.error && !r.error.status)) return false; // still suspended, or offline
  // lifted (or the session ran out): sign in again as usual
  try { localStorage.removeItem(BAN); } catch { /* private mode */ }
  return true;
}
const CHECKED = "rw-ban-checked";
async function call(action: string, body: object, token?: string): Promise<{ session?: AuthSession; user?: AuthUser; type?: string; error?: Err }> {
  try {
    const r = await fetch(`/api/auth/${action}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (j.error?.banned) suspend(j.error.banned, token);
    return { ...j, error: j.error ? { message: j.error.message, status: r.status } : null };
  } catch { return { error: { message: "Network error — check your connection and try again." } }; }
}
const lang = () => (typeof document !== "undefined" && document.documentElement.lang === "hi" ? "hi" : "en");

/** First use on a page: saved session, an email link in the address, or a session from the old service. */
function start() {
  if (ready) return ready;
  ready = (async () => {
    current = read();
    const u = new URL(window.location.href); const t = u.searchParams.get("rw_auth");
    if (t) {
      u.searchParams.delete("rw_auth"); u.searchParams.delete("rw_type"); history.replaceState(history.state, "", u.pathname + u.search + u.hash);
      const r = await call("link", { token: t });
      if (r.session) { firstEvent = r.type === "recovery" ? "PASSWORD_RECOVERY" : "SIGNED_IN"; current = r.session; try { localStorage.setItem(KEY, JSON.stringify(r.session)); } catch { /* private mode */ } }
    } else if (!current) {
      try {
        const old = JSON.parse(localStorage.getItem(OLD) || "null") as { access_token?: string; refresh_token?: string } | null;
        if (old?.access_token || old?.refresh_token) { const r = await call("exchange", { access_token: old.access_token, refresh_token: old.refresh_token }); localStorage.removeItem(OLD); if (r.session) { current = r.session; localStorage.setItem(KEY, JSON.stringify(r.session)); } }
      } catch { /* nothing to carry over */ }
    } else if (Date.now() - Number(localStorage.getItem(CHECKED) || 0) > 10 * 60_000) {
      // a student suspended while signed in: noticed within ten minutes of their next visit (one cached read on the server)
      try { localStorage.setItem(CHECKED, String(Date.now())); } catch { /* private mode */ }
      void call("check", {}, current.access_token);
    }
    if (current && current.expires_at - Date.now() / 1000 < 27 * 86400) {
      // older than ~3 days: get a fresh one quietly (keeps an active student signed in)
      void call("refresh", {}, current.access_token).then((r) => { if (r.session) set(r.session, "TOKEN_REFRESHED"); else if (r.error?.status === 401) set(null, "SIGNED_OUT"); });
    }
  })();
  return ready;
}
const done = (s?: AuthSession, e: Event = "SIGNED_IN") => { if (s) set(s, e); };

export const auth = {
  async getSession() { await start(); return { data: { session: current ?? null }, error: null }; },
  async getUser() { await start(); return { data: { user: current?.user ?? null }, error: current ? null : { message: "Not signed in" } }; },
  onAuthStateChange(cb: Cb) {
    subs.add(cb);
    void start().then(() => { if (subs.has(cb)) cb(firstEvent, current ?? null); });
    return { data: { subscription: { unsubscribe: () => { subs.delete(cb); } } } };
  },
  async signInWithPassword(o: { email: string; password: string; options?: { captchaToken?: string } }) {
    const r = await call("signin", { email: o.email, password: o.password, captchaToken: o.options?.captchaToken }); done(r.session);
    return { data: { session: r.session ?? null, user: r.session?.user ?? null }, error: r.error ?? null };
  },
  async signUp(o: { email: string; password: string; options?: { data?: Meta; emailRedirectTo?: string; captchaToken?: string } }) {
    const r = await call("signup", { email: o.email, password: o.password, name: o.options?.data?.full_name, redirectTo: o.options?.emailRedirectTo, captchaToken: o.options?.captchaToken, lang: lang() });
    return { data: { user: r.user ?? null, session: null }, error: r.error ?? null };
  },
  async signInWithOtp(o: { email: string; options?: { emailRedirectTo?: string; shouldCreateUser?: boolean; captchaToken?: string } }) {
    const r = await call("magic", { email: o.email, redirectTo: o.options?.emailRedirectTo, shouldCreateUser: o.options?.shouldCreateUser !== false, captchaToken: o.options?.captchaToken, lang: lang() });
    return { data: {}, error: r.error ?? null };
  },
  async resetPasswordForEmail(email: string, o?: { redirectTo?: string; captchaToken?: string }) {
    const r = await call("reset", { email, redirectTo: o?.redirectTo, captchaToken: o?.captchaToken, lang: lang() }); return { data: {}, error: r.error ?? null };
  },
  async resend(o: { type: string; email: string; options?: { emailRedirectTo?: string; captchaToken?: string } }) {
    const r = await call("resend", { type: o.type, email: o.email, redirectTo: o.options?.emailRedirectTo, captchaToken: o.options?.captchaToken, lang: lang() }); return { data: {}, error: r.error ?? null };
  },
  /** The 6-digit code from an email. A password-reset code signs in as "PASSWORD_RECOVERY", so the screen asks for the new one. */
  // options.hold: wait that long before telling the page (so the "code accepted" animation can play first)
  async verifyOtp(o: { email: string; token: string; type: string; options?: { hold?: number } }) {
    const type = o.type === "signup" || o.type === "recovery" ? o.type : "magic";
    const r = await call("verify", { email: o.email, code: o.token, type });
    const tell = () => done(r.session, type === "recovery" ? "PASSWORD_RECOVERY" : "SIGNED_IN");
    if (r.session && o.options?.hold) setTimeout(tell, o.options.hold); else tell();
    return { data: { session: r.session ?? null, user: r.session?.user ?? null }, error: r.error ?? null };
  },
  async updateUser(o: { password?: string; data?: Meta }) {
    await start(); if (!current) return { data: { user: null }, error: { message: "Please sign in again." } };
    const r = await call("update", { ...(o.password !== undefined ? { password: o.password } : {}), ...(o.data?.full_name !== undefined ? { name: o.data.full_name } : {}) }, current.access_token);
    done(r.session, "USER_UPDATED"); return { data: { user: r.session?.user ?? null }, error: r.error ?? null };
  },
  async signInWithIdToken(o: { provider: string; token: string; nonce?: string }) {
    const r = await call("google", { credential: o.token, nonce: o.nonce }); done(r.session);
    return { data: { session: r.session ?? null, user: r.session?.user ?? null }, error: r.error ?? null };
  },
  async signInWithOAuth(_o: unknown) { void _o; return { data: {}, error: { message: "Google sign-in didn't load. Check your connection and try the Google button again." } }; },
  async signOut() { await start(); set(null, "SIGNED_OUT"); return { error: null }; },
};

/** What the sign-in screens are handed: `client.auth` is the sign-in above. */
export const client = { auth };
export type AuthClient = typeof client;
