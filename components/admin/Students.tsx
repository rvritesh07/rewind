"use client";
// Admin → Students: every account with its Plus status and payments, like a spreadsheet. Owner and admins only (the
// API checks; other roles don't see the tab). Nothing is kept in the browser: each view asks the server again.
// Deleting an account takes three things, as for any destructive admin action in serious products: the student's email
// typed again, a one-time code sent to the admin's own email, and a last "Delete" in the confirmation box. It's logged.
// Suspending (lib/bans) is reversible, so it takes a confirmation box and a note of why; it's logged too.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authHeader } from "../feedbackSend";
import "./students.css";

type Row = { id: string; email: string; full_name: string | null; created_at: string; last_sign_in_at: string | null; confirmed: number;
  plan: string | null; until: string | null; test: number | null; banned: string | null; pays: number; paid: number; uploads: number };
type Totals = { users: number; new7: number; active30: number; plus: number; revenue: number };
type Detail = { user: Row & { google: number; password: number; email_confirmed_at: string | null }; plus: { plan: string; until: string; test: number } | null;
  pays: { pay_id: string; plan: string; amount: number; test: number; refunded: number; at: string }[];
  uploads: { id: string; subject: string; year: number; published: number; created_at: string }[]; saved: number; admin: boolean;
  ban: { until: string; reason: string | null; at: string } | null };

const day = (s?: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const ago = (s?: string | null) => { if (!s) return "Never"; const d = Math.round((Date.now() - Date.parse(s)) / 86_400_000); return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 30 ? `${d} days ago` : day(s); };
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const plusNow = (r: { until: string | null; test: number | null }) => !!r.until && Date.parse(r.until) > Date.now() && !r.test;
const FILTERS = [["all", "Everyone"], ["active", "Active · 30 days"], ["plus", "On Plus"], ["paid", "Ever paid"], ["banned", "Suspended"]] as const;
const FOREVER = "9999";
const banEnd = (until: string) => (until.startsWith(FOREVER) ? "until lifted" : `till ${day(until)}`);
const LENGTHS = [["1d", "1 day"], ["7d", "7 days"], ["30d", "30 days"], ["forever", "Until I lift it"]] as const;

async function api(path: string, init?: RequestInit) {
  const r = await fetch(path, { ...init, cache: "no-store", headers: { "content-type": "application/json", ...(await authHeader()), ...(init?.headers || {}) } });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "That didn't work."); return j;
}

export default function Students() {
  const [q, setQ] = useState(""); const [f, setF] = useState<string>("all"); const [page, setPage] = useState(0);
  const [data, setData] = useState<{ rows: Row[]; total: number; totals: Totals } | null>(null); const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    setErr("");
    try { setData(await api(`/api/admin/students?q=${encodeURIComponent(q)}&f=${f}&page=${page}`)); } catch (e) { setErr((e as Error).message); }
  }, [q, f, page]);
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);
  const t = data?.totals; const pages = data ? Math.max(1, Math.ceil(data.total / 50)) : 1;
  return (
    <div className="st-root">
      <div className="st-cards">
        <div><b>{t ? t.users.toLocaleString("en-IN") : "—"}</b><span>Accounts</span></div>
        <div><b>{t ? (t.new7 || 0).toLocaleString("en-IN") : "—"}</b><span>New this week</span></div>
        <div><b>{t ? (t.active30 || 0).toLocaleString("en-IN") : "—"}</b><span>Active · 30 days</span></div>
        <div><b>{t ? t.plus.toLocaleString("en-IN") : "—"}</b><span>On Plus now</span></div>
        <div><b>{t ? rupees(t.revenue) : "—"}</b><span>Paid in total</span></div>
      </div>
      <div className="st-bar">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search by name or email" aria-label="Search students" />
        <div className="st-seg" role="radiogroup" aria-label="Show">{FILTERS.map(([k, l]) => <button key={k} role="radio" aria-checked={f === k} onClick={() => { setF(k); setPage(0); }}>{l}</button>)}</div>
      </div>
      {err && <p className="st-err" role="alert">{err}</p>}
      <div className="st-table" role="region" aria-label="Students" tabIndex={0}>
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Last sign-in</th><th>Plus</th><th className="n">Payments</th><th className="n">Paid</th><th className="n">Uploads</th></tr></thead>
          <tbody>
            {!data ? <tr><td colSpan={8} className="st-empty">Loading…</td></tr>
              : !data.rows.length ? <tr><td colSpan={8} className="st-empty">No one matches.</td></tr>
              : data.rows.map((r) => (
                <tr key={r.id} onClick={() => setOpen(r.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setOpen(r.id); }} aria-label={`Open ${r.email}`}>
                  <td>{r.full_name || <span className="st-dim">—</span>}</td>
                  <td className="st-mail">{r.email}{!r.confirmed && <span className="st-tag">unverified</span>}{r.banned && <span className="st-tag st-ban">suspended</span>}</td>
                  <td>{day(r.created_at)}</td><td>{ago(r.last_sign_in_at)}</td>
                  <td>{plusNow(r) ? <span className="st-plus">{r.plan || "Plus"} · till {day(r.until)}</span> : r.until ? <span className="st-dim">Ended {day(r.until)}</span> : <span className="st-dim">—</span>}</td>
                  <td className="n">{r.pays || ""}</td><td className="n">{r.paid ? rupees(r.paid) : ""}</td><td className="n">{r.uploads || ""}</td>
                </tr>))}
          </tbody>
        </table>
      </div>
      {data && data.total > 50 && (
        <div className="st-pages"><button className="btn btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page + 1} of {pages} · {data.total.toLocaleString("en-IN")} accounts</span>
          <button className="btn btn-sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button></div>)}
      {open && <Drawer id={open} onClose={() => setOpen(null)} onDeleted={() => { setOpen(null); void load(); }} onChanged={() => void load()} />}
    </div>);
}

/** One student: details, payments, uploads; and the protected Delete. */
function Drawer({ id, onClose, onDeleted, onChanged }: { id: string; onClose: () => void; onDeleted: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null); const [err, setErr] = useState(""); const [del, setDel] = useState(false); const [sus, setSus] = useState(false);
  const fetchOne = useCallback(() => api(`/api/admin/students?id=${id}`).then(setD).catch((e) => setErr((e as Error).message)), [id]);
  useEffect(() => { void fetchOne(); }, [fetchOne]);
  const changed = () => { setSus(false); void fetchOne(); onChanged(); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !del && !sus) onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose, del, sus]);
  const u = d?.user;
  return (
    <div className="st-wrap" onClick={onClose}>
      <aside className="st-drawer" role="dialog" aria-modal="true" aria-label="Student" onClick={(e) => e.stopPropagation()}>
        <button className="st-x" onClick={onClose} aria-label="Close">✕</button>
        {err ? <p className="st-err">{err}</p> : !u ? <p className="st-dim">Loading…</p> : (<>
          <h3>{u.full_name || u.email}</h3>
          <p className="st-dim">{u.email}{d!.admin ? " · Team" : ""}</p>
          <dl className="st-dl">
            <dt>Joined</dt><dd>{day(u.created_at)}</dd>
            <dt>Last sign-in</dt><dd>{ago(u.last_sign_in_at)}</dd>
            <dt>Email</dt><dd>{u.email_confirmed_at ? "Verified" : "Not verified"}</dd>
            <dt>Signs in with</dt><dd>{[u.google ? "Google" : "", u.password ? "Password" : "", "Email code"].filter(Boolean).join(" · ")}</dd>
            <dt>Plus</dt><dd>{d!.plus ? `${d!.plus.plan || "Plus"} · ${plusNow(d!.plus) ? "till" : "ended"} ${day(d!.plus.until)}${d!.plus.test ? " (test)" : ""}` : "Never"}</dd>
            <dt>Saved papers</dt><dd>{d!.saved}</dd>
          </dl>
          {d!.ban && <div className="st-banned" role="status"><b>Suspended {banEnd(d!.ban.until)}</b>{d!.ban.reason && <span>{d!.ban.reason}</span>}<span className="st-dim">Since {day(d!.ban.at)}</span></div>}
          <h4>Payments</h4>
          {d!.pays.length ? <table className="st-mini"><thead><tr><th>Date</th><th>Plan</th><th className="n">Amount</th><th>Razorpay ID</th></tr></thead><tbody>
            {d!.pays.map((p) => <tr key={p.pay_id}><td>{day(p.at)}</td><td>{p.plan}{p.test ? " · test" : ""}{p.refunded ? " · refunded" : ""}</td><td className="n">{rupees(p.amount)}</td><td className="st-mono">{p.pay_id}</td></tr>)}
          </tbody></table> : <p className="st-dim">None</p>}
          <h4>Papers shared</h4>
          {d!.uploads.length ? <ul className="st-list">{d!.uploads.map((p) => <li key={p.id}><Link href={`/paper/${p.id}`} target="_blank">{p.subject} {p.year}</Link>{!p.published && <span className="st-dim"> · hidden</span>}</li>)}</ul> : <p className="st-dim">None</p>}
          {!d!.admin && <div className="st-danger"><div><b>{d!.ban ? "Lift the suspension" : "Suspend this account"}</b><span>{d!.ban ? "They can sign in again straight away." : "They're signed out everywhere and can't sign in until it ends. Nothing is deleted."}</span></div>
            <button className="btn" onClick={() => setSus(true)}>{d!.ban ? "Lift suspension…" : "Suspend…"}</button></div>}
          {!d!.admin && <div className="st-danger"><div><b>Delete this account</b><span>Removes the account and everything kept for them. Papers they shared stay, without their name; payment records are kept. Can't be undone.</span></div>
            <button className="btn st-del" onClick={() => setDel(true)}>Delete account…</button></div>}
          {sus && <Suspend id={id} email={u.email} lifting={!!d!.ban} onClose={() => setSus(false)} onDone={changed} />}
          {del && <Confirm id={id} email={u.email} onClose={() => setDel(false)} onDone={onDeleted} />}
        </>)}
      </aside>
    </div>);
}

/** Suspend for a while or until lifted (with a note for the team), or lift it. Reversible, so one confirmation. */
function Suspend({ id, email, lifting, onClose, onDone }: { id: string; email: string; lifting: boolean; onClose: () => void; onDone: () => void }) {
  const [len, setLen] = useState<string>("7d"); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const go = async () => { setBusy(true); setErr(""); try { await api("/api/admin/students", { method: "POST", body: JSON.stringify(lifting ? { action: "unsuspend", id } : { action: "suspend", id, len, reason }) }); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="st-modal-wrap" onClick={onClose}>
      <div className="st-modal" role="dialog" aria-modal="true" aria-labelledby="st-s-t" onClick={(e) => e.stopPropagation()}>
        <h3 id="st-s-t">{lifting ? "Lift the suspension?" : "Suspend this account?"}</h3>
        <p>{lifting ? <><b>{email}</b> can sign in again straight away.</> : <><b>{email}</b> is signed out on every device and can&apos;t sign in until it ends. They&apos;re told until when.</>}</p>
        {!lifting && <>
          <div className="st-seg st-len" role="radiogroup" aria-label="How long">{LENGTHS.map(([k, l]) => <button key={k} role="radio" aria-checked={len === k} onClick={() => setLen(k)}>{l}</button>)}</div>
          <label>Why (only the team sees this)<textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} rows={3} placeholder="e.g. Uploaded non-paper images again after a warning" /></label>
        </>}
        {err && <p className="st-err" role="alert">{err}</p>}
        <div className="st-m-acts"><button className="btn" onClick={onClose}>Cancel</button>
          <button className={lifting ? "btn btn-primary" : "btn st-del"} disabled={busy || (!lifting && !reason.trim())} onClick={go}>{busy ? "Saving…" : lifting ? "Lift suspension" : "Suspend"}</button></div>
      </div>
    </div>);
}

/** The protected step: type the email, get a code on the admin's own email, enter it, delete. */
function Confirm({ id, email, onClose, onDone }: { id: string; email: string; onClose: () => void; onDone: () => void }) {
  const [typed, setTyped] = useState(""); const [code, setCode] = useState(""); const [sent, setSent] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const match = typed.trim().toLowerCase() === email.toLowerCase();
  const send = async () => { setBusy(true); setErr(""); try { const j = await api("/api/admin/students", { method: "POST", body: JSON.stringify({ action: "code" }) }); setSent(j.to); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const go = async () => { setBusy(true); setErr(""); try { await api("/api/admin/students", { method: "POST", body: JSON.stringify({ action: "delete", id, email: typed, code }) }); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  return (
    <div className="st-modal-wrap" onClick={onClose}>
      <div className="st-modal" role="alertdialog" aria-modal="true" aria-labelledby="st-m-t" onClick={(e) => e.stopPropagation()}>
        <h3 id="st-m-t">Delete this account?</h3>
        <p>This permanently deletes <b>{email}</b> and all the data linked to it. It can't be undone.</p>
        <label>Type the student's email to confirm<input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={email} autoComplete="off" spellCheck={false} /></label>
        <label>Code from your email
          <span className="st-code"><input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6 digits" disabled={!sent} />
            <button className="btn btn-sm" onClick={send} disabled={busy}>{sent ? "Send again" : "Send code"}</button></span>
          {sent && <small>Sent to {sent}. It works once, for 10 minutes.</small>}</label>
        {err && <p className="st-err" role="alert">{err}</p>}
        <div className="st-m-acts"><button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn st-del" disabled={!match || code.length !== 6 || busy} onClick={go}>{busy ? "Deleting…" : "Delete account"}</button></div>
      </div>
    </div>);
}
