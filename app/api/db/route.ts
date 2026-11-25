import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { RPCS, TABLES, type Spec } from "@/lib/db/spec";

// Runs a browser's database request (lib/db/client.ts) as that signed-in person: the same access rules apply as
// when the browser talked to Supabase directly. This is the one place to point at Cloudflare D1 later.
export const dynamic = "force-dynamic";
const COL = /^[a-z_][a-z0-9_]*$/;

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.json({ data: null, error: { message: "Not configured" } }, { status: 503 });
  const s = (await req.json().catch(() => null)) as Spec | null;
  const bad = (m: string) => NextResponse.json({ data: null, error: { message: m } }, { status: 400 });
  if (!s) return bad("Bad request");
  const auth = req.headers.get("authorization");
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: auth ? { Authorization: auth } : {}, fetch: (i: RequestInfo | URL, init?: RequestInit) => fetch(i, { ...init, cache: "no-store" }) } });
  try {
    if (s.rpc) {
      if (!RPCS.has(s.rpc)) return bad("Unknown function");
      const r = await sb.rpc(s.rpc, s.args || {});
      return out(r);
    }
    if (!s.table || !TABLES.has(s.table)) return bad("Unknown table");
    for (const f of s.filters || []) if (!COL.test(f.col)) return bad("Bad column");
    for (const o of s.order || []) if (!COL.test(o.col)) return bad("Bad column");
    const t = sb.from(s.table);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q: any;
    const opts = s.count ? { count: s.count, head: !!s.head } : undefined;
    switch (s.action || "select") {
      case "select": q = t.select(s.columns || "*", opts); break;
      case "insert": q = t.insert(s.values as never, opts); break;
      case "update": q = t.update(s.values as never, opts); break;
      case "upsert": q = t.upsert(s.values as never, { ...(s.onConflict ? { onConflict: s.onConflict } : {}), ...(s.ignoreDuplicates ? { ignoreDuplicates: true } : {}), ...(opts || {}) }); break;
      case "delete": q = t.delete(opts); break;
      default: return bad("Bad action");
    }
    if (s.action && s.action !== "select" && s.returning) q = q.select(s.columns || "*");
    for (const f of s.filters || []) q = f.op === "in" ? q.in(f.col, f.val as unknown[]) : q[f.op](f.col, f.val);
    for (const o of s.order || []) q = q.order(o.col, { ascending: o.ascending ?? true, ...(o.nullsFirst !== undefined ? { nullsFirst: o.nullsFirst } : {}) });
    if (s.range) q = q.range(s.range[0], s.range[1]); else if (s.limit) q = q.limit(s.limit);
    if (s.single === "single") q = q.single(); else if (s.single === "maybe") q = q.maybeSingle();
    return out(await q);
  } catch (e) {
    return NextResponse.json({ data: null, error: { message: (e as Error).message } }, { status: 500 });
  }
}
function out(r: { data: unknown; error: { message: string; code?: string } | null; count?: number | null }) {
  return NextResponse.json({ data: r.data ?? null, error: r.error ? { message: r.error.message, code: r.error.code } : null, count: r.count ?? null }, { headers: { "cache-control": "no-store" } });
}
