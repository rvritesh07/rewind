"use client";
// Team: who else can work in this admin panel, with what role, and what everyone did.
// The owner adds people by email; access starts when that email signs in and ends the moment it's removed.
import { db } from "@/lib/db/client";
import { useCallback, useEffect, useState } from "react";
import { client } from "@/lib/authClient";
import { fmtDate } from "./shared";

type Member = { email: string; role: Role; created_at: string };
type Role = "admin" | "uploader" | "reviewer" | "writer";
type Log = { id: number; at: string; email: string | null; role: string | null; action: string; what: string | null; ref: string | null };

export const ROLES: Record<Role, { name: string; can: string }> = {
  admin: { name: "Admin", can: "Everything except managing the team" },
  uploader: { name: "Uploader", can: "Upload papers, check them and answer requests; can't delete or change site structure" },
  reviewer: { name: "Reviewer", can: "Check papers (approve or reject) and answer requests" },
  writer: { name: "Writer", can: "Blog only: write their own articles and send them to you. You put them out" },
};
const ROLE_NAME: Record<string, string> = { owner: "Owner", admin: "Admin", uploader: "Uploader", reviewer: "Reviewer", writer: "Writer" };

export default function Team({ role, myEmail }: { role: string; myEmail: string }) {
  const sb = client;
  const owner = role === "owner";
  const [list, setList] = useState<Member[] | null>(null); const [joined, setJoined] = useState<Record<string, boolean>>({});
  const [log, setLog] = useState<Log[] | null>(null); const [logFilter, setLogFilter] = useState("");
  const [email, setEmail] = useState(""); const [newRole, setNewRole] = useState<Role>("uploader");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const load = useCallback(async () => {
    const [m, j, l] = await Promise.all([
      db.from("team").select("*").order("created_at"),
      db.rpc("team_joined"),
      db.from("team_log").select("*").order("at", { ascending: false }).limit(200),
    ]);
    setList((m.data || []) as Member[]);
    setJoined(Object.fromEntries(((j.data || []) as { email: string; joined: boolean }[]).map((x) => [x.email, x.joined])));
    setLog((l.data || []) as Log[]);
  }, [sb]);
  useEffect(() => { load(); }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault(); const em = email.trim().toLowerCase(); if (!em || busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return setMsg({ ok: false, t: "That doesn't look like an email address." });
    if (em === myEmail.toLowerCase()) return setMsg({ ok: false, t: "That's you — you're the owner already." });
    setBusy(true); setMsg(null);
    const { data: u } = await sb.auth.getUser();
    const { error } = await db.from("team").insert({ email: em, role: newRole, added_by: u.user?.id });
    setBusy(false);
    if (error) return setMsg({ ok: false, t: error.code === "23505" ? "This email is already on the team." : error.message });
    setEmail(""); setMsg({ ok: true, t: `Added. Ask them to sign in to Rewind with ${em} (Google or email) — then open rewindpyq.com/admin.` }); load();
  };
  const change = async (m: Member, r: Role) => { const { error } = await db.from("team").update({ role: r }).eq("email", m.email); if (error) setMsg({ ok: false, t: error.message }); load(); };
  const remove = async (m: Member) => {
    if (!window.confirm(`Remove ${m.email} from the team? Their admin access ends right away. Papers they added stay.`)) return;
    const { error } = await db.from("team").delete().eq("email", m.email); if (error) setMsg({ ok: false, t: error.message }); load();
  };

  const shown = (log || []).filter((x) => !logFilter || x.email === logFilter);
  const people = [...new Set((log || []).map((x) => x.email).filter(Boolean))] as string[];

  return (
    <div className="panel tm">
      <div className="tm-list">
        <div className="tm-row">
          <div className="tm-who"><b>{myEmail}</b><span className="hint">{owner ? "You" : "Signed in"}</span></div>
          <span className="tm-role owner">{ROLE_NAME[role] || role}</span>
        </div>
        {!list ? <p className="hint">Loading…</p> : list.map((m) => (
          <div key={m.email} className="tm-row">
            <div className="tm-who"><b>{m.email}</b><span className="hint">{joined[m.email] ? `Added ${fmtDate(m.created_at)}` : "Waiting for first sign-in"}</span></div>
            {owner ? (
              <div className="tm-acts">
                <div className="select"><select className="input" value={m.role} onChange={(e) => change(m, e.target.value as Role)} aria-label={`Role for ${m.email}`}>
                  {(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r].name}</option>)}
                </select></div>
                <button className="btn btn-sm tm-x" onClick={() => remove(m)}>Remove</button>
              </div>
            ) : <span className="tm-role">{ROLES[m.role].name}</span>}
          </div>
        ))}
        {list && !list.length && <p className="hint">Nobody else yet.</p>}
      </div>

      {owner && (
        <form className="tm-add" onSubmit={add}>
          <h3>Add someone</h3>
          <div className="tm-add-row">
            <input className="input" type="email" aria-label="Email" placeholder="their.email@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            <div className="select"><select className="input" aria-label="Role" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
              {(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r].name}</option>)}
            </select></div>
            <button className="btn btn-primary" disabled={busy || !email.trim()}>{busy ? "Adding…" : "Add"}</button>
          </div>
          <p className="hint">{ROLES[newRole].name}: {ROLES[newRole].can}.</p>
        </form>
      )}
      {msg && <p className={`nf-note ${msg.ok ? "ok" : "bad"}`}>{msg.t}</p>}

      <details className="tm-roles"><summary>What each role can do</summary>
        <ul><li><b>Owner</b> — everything, and the only one who can add or remove people.</li>
          {(Object.keys(ROLES) as Role[]).map((r) => <li key={r}><b>{ROLES[r].name}</b> — {ROLES[r].can}.</li>)}</ul>
      </details>

      <div className="tm-log-head"><h3>Activity</h3>
        {people.length > 1 && <div className="select"><select className="input" value={logFilter} onChange={(e) => setLogFilter(e.target.value)} aria-label="Filter by person">
          <option value="">Everyone</option>{people.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>}
      </div>
      {!log ? <p className="hint">Loading…</p> : !shown.length ? <p className="hint">Nothing yet — uploads, approvals, rejections, deletions and team changes show here.</p> : (
        <ul className="tm-log">{shown.map((x) => (
          <li key={x.id}>
            <span className="tm-when">{new Date(x.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
            <span><b>{x.email === myEmail.toLowerCase() ? "You" : x.email || "Someone"}</b> {x.action}{x.what ? <> — {x.ref && /published|edited|added/.test(x.action) ? <a href={`/paper/${x.ref}`} target="_blank" rel="noopener">{x.what}</a> : x.what}</> : null}</span>
          </li>
        ))}</ul>
      )}
    </div>
  );
}
