"use client";
// Contact → a message to us without leaving Rewind. Signed in only: that's the address we answer.
import { useEffect, useState } from "react";
import { authHeader } from "./feedbackSend";
import { SITE } from "@/lib/site";
import Link from "./Link";

export default function WriteUs() {
  const [auth, setAuth] = useState<HeadersInit | null>(null); const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => { void authHeader().then((h) => setAuth(Object.keys(h).length ? h : null)).catch(() => {}); }, []);
  if (!auth) return <div className="info-actions"><Link className="main" href="/account?mode=signin&next=/contact">Sign in to write to us</Link><a href={`mailto:${SITE.support}`}>Email us</a></div>;
  if (msg?.ok) return <p role="status"><b>{msg.t}</b></p>;
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify({ body }) }), j = await r.json().catch(() => ({}));
      setMsg(r.ok ? { ok: true, t: "Sent. We reply by email within 2 working days." } : { ok: false, t: j.error || "It didn't send. Try again." });
    } catch { setMsg({ ok: false, t: "No connection. Try again." }); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={send}>
      <label htmlFor="wu" style={{ display: "block", marginBottom: 8 }}>Your message</label>
      <textarea id="wu" className="input" rows={5} style={{ minHeight: 130 }} required minLength={5} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
      {msg && <p role="alert">{msg.t}</p>}
      <div style={{ marginTop: 12 }}><button className="rw-btn ink" disabled={busy}>{busy ? "Sending…" : "Send"}</button></div>
    </form>
  );
}
