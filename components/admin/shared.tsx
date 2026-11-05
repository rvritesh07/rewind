"use client";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Cat = { id: string; name: string; name_hi: string | null; sort: number; active: boolean };
export type Body = { id: string; category_id: string; kind: string; name: string; short_name: string | null; name_hi: string | null; conducted_by: string | null; state: string | null; district: string | null; aishe_code: string | null; university_type: string | null; website: string | null; source: string | null; active: boolean };
export type Program = { id: string; body_id: string; name: string; name_hi: string | null; level: string | null; sort: number; active: boolean };
export type Subject = { id: string; program_id: string; name: string; code: string | null; name_hi: string | null; sort: number; active: boolean };

export const KINDS = ["board", "university", "exam", "recruiter", "other"];
export const LEVELS = ["school", "diploma", "ug", "pg", "phd", "entrance", "recruitment", "other"];

export const label = (b: { short_name?: string | null; name: string }) => (b.short_name ? `${b.short_name} — ${b.name}` : b.name);

// Fetch every row of a table in pages (Supabase caps responses at 1000 rows).
export async function fetchAll<T>(sb: SupabaseClient, table: string, select = "*", order = "name"): Promise<T[]> {
  const out: T[] = []; const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await sb.from(table).select(select).order(order).range(from, from + size - 1);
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

export function Msg({ m }: { m: { ok: boolean; t: string } | null }) {
  return m ? <div className={`msg ${m.ok ? "ok" : "err"}`}>{m.t}</div> : null;
}
