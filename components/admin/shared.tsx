"use client";
import { ensureHuman } from "@/components/Turnstile";
import { db } from "@/lib/db/client";
import type { AuthClient } from "@/lib/authClient";
import { useCallback, useEffect, useRef, useState } from "react";

export type Cat = { id: string; name: string; name_hi: string | null; sort: number; active: boolean };
export type Body = { id: string; category_id: string; kind: string; name: string; short_name: string | null; name_hi: string | null; conducted_by: string | null; state: string | null; district: string | null; aishe_code: string | null; university_type: string | null; website: string | null; source: string | null; active: boolean };
export type Program = { id: string; body_id: string; name: string; name_hi: string | null; level: string | null; sort: number; active: boolean };
export type Subject = { id: string; program_id: string; name: string; code: string | null; name_hi: string | null; sort: number; active: boolean };

// A count in D1 reads every row it counts, and the crawler's list runs to hundreds of thousands. The admin's badges
// only need to say "a few" or "lots", so they stop at 500 and show "500+".
// shortcut: a status list pages to 500 items (50 pages), upgrade when a queue is really worked past that
export const CAP = 500;
export const capLabel = (n: number) => (n > CAP ? `${CAP}+` : n.toLocaleString("en-IN"));
/** rows up to CAP + 1, so the caller can tell "exactly n" from "more than CAP" */
export const capCount = async (q: { limit: (n: number) => PromiseLike<{ data: unknown[] | null }> }) => ((await q.limit(CAP + 1)).data || []).length;

export const KINDS = ["board", "university", "exam", "recruiter", "other"];
export const LEVELS = ["school", "diploma", "ug", "pg", "phd", "entrance", "recruitment", "other"];

// stray punctuation from imported lists (": Children's Research University") never shows
const tidy = (s: string) => s.replace(/^[\s:;,.\-–—]+/, "").trim();
export const label = (b: { short_name?: string | null; name: string }) => (b.short_name ? `${tidy(b.short_name)} — ${tidy(b.name)}` : tidy(b.name));

// Fetch every row of a table in pages (responses are capped at 1000 rows). Kept for 2 minutes while the admin
// panel is open (every tab needs the 1,400+ boards), and read again as soon as anything writes to that table.
const kept = new Map<string, { at: number; p: Promise<unknown[]> }>(); const KEEP = new Set(["bodies", "categories", "programs", "subjects"]);
if (typeof window !== "undefined") window.addEventListener("rw:db-write", (e) => { const t = (e as CustomEvent<string>).detail; for (const k of [...kept.keys()]) if (k.startsWith(`${t}|`)) kept.delete(k); });
export function fetchAll<T>(sb: AuthClient, table: string, select = "*", order = "name"): Promise<T[]> {
  if (!KEEP.has(table)) { void sb; return readAll<T>(table, select, order); } // lists the crawler changes on its own are always read fresh
  const k = `${table}|${select}|${order}`; const hit = kept.get(k);
  if (hit && Date.now() - hit.at < 120_000) return hit.p as Promise<T[]>;
  const p = readAll<T>(table, select, order); kept.set(k, { at: Date.now(), p }); p.catch(() => kept.delete(k));
  void sb; return p;
}
async function readAll<T>(table: string, select: string, order: string): Promise<T[]> {
  const out: T[] = []; const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await db.from(table).select(select).order(order).range(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...((data || []) as T[]));
    if (!data || data.length < size) break;
  }
  return out;
}

// Small CSV parser (quoted fields, commas, newlines inside quotes).
export function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  const [head, ...rest] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/^﻿/, ""));
  return rest.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
export const nul = (s?: string | null) => (s && s.trim() ? s.trim() : null);

// A done message fades away after a few seconds (it stayed until the next action); a problem stays until it's read,
// and progress ("Working… 3 of 9", "carrying on…") stays while the work runs. keep: a job is still running (Auto-fetch's
// "Run all", an import): each round's report stays until the next one, and the last one fades once the job ends.
export function Msg({ m, keep = false }: { m: { ok: boolean; t: string } | null; keep?: boolean }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    setGone(false); if (keep || !m?.ok || /…|\.\.\.$/.test(m.t)) return;
    const id = setTimeout(() => setGone(true), Math.min(12_000, 4000 + m.t.length * 40)); // longer messages stay a little longer
    return () => clearTimeout(id);
  }, [m, keep]);
  return m && !gone ? <div className={`msg ${m.ok ? "ok" : "err"}`} role={m.ok ? "status" : "alert"}>{m.t}</div> : null;
}

// One date style everywhere in admin: "18 Nov 2026" / "18 Nov 2026, 10:53"
export const fmtDate = (d: string | number | Date) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const fmtDateTime = (d: string | number | Date) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

// Send the admin to another section (AdminApp listens)
export const goTab = (t: string) => window.dispatchEvent(new CustomEvent("rw:admin-tab", { detail: t }));

// Paper languages as students see them. A fixed list keeps the labels the same everywhere; "Other…" allows anything.
export const LANGS = ["English", "Hindi", "Hindi + English", "Urdu", "Sanskrit", "Bengali", "Odia", "Santali", "Khortha", "Punjabi", "Marathi", "Gujarati", "Tamil", "Telugu", "Kannada", "Malayalam"];
export function LangSelect({ value, onChange, name }: { value?: string; onChange?: (v: string) => void; name?: string }) {
  const known = !value || LANGS.includes(value);
  const v = value ?? "English";
  return known ? (
    <div className="select"><select name={name} value={v} onChange={(e) => onChange?.(e.target.value === "__other" ? "" : e.target.value)}>
      {LANGS.map((l) => <option key={l}>{l}</option>)}<option value="__other">Other…</option></select></div>
  ) : (
    <div style={{ display: "flex", gap: 6 }}><input className="input" name={name} value={v} autoFocus placeholder="Language" onChange={(e) => onChange?.(e.target.value)} />
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange?.("English")} title="Back to the list">List</button></div>
  );
}

// A one-line "Saved ✓" that fades, for edits that save on their own
export function useFlash(): [string, (t: string) => void] {
  const [t, setT] = useState(""); const timer = useRef<number>(0);
  const flash = useCallback((x: string) => { setT(x); clearTimeout(timer.current); timer.current = window.setTimeout(() => setT(""), 2200); }, []);
  return [t, flash];
}

/** Stores an admin's picture (a notification's or an email's) and gives back its path, which /api/push/image serves. */
export async function putPicture(blob: Blob, token: string): Promise<string> {
  await ensureHuman(); // uploads pass the quick human check (middleware), as Add papers does
  const r = await fetch("/api/storage/presign", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ path: `notify/${crypto.randomUUID()}.jpg` }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.url) throw new Error(j.error || "Picture storage isn't available right now.");
  const put = await fetch(j.url, { method: "PUT", body: blob, headers: { "content-type": "image/jpeg" } }); if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  return j.path;
}
