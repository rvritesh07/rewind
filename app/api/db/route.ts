import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { RPCS, TABLES, type Spec } from "@/lib/db/spec";
import { CORE_ON, CORE_TABLES, coreRpc, d1For, hasCoreRpc } from "@/lib/coreDb";
import { isAdminRole, isStaff, who } from "@/lib/whoServer";

// Runs a browser's database request (lib/db/client.ts) as that signed-in person: the same access rules apply as
// when the browser talked to Supabase directly. Catalogue / paper tables live on Cloudflare D1 now: for those the same
// access rules are checked here (team roles), and the activity log / notifications are written as the database did.
// Who may do what on D1 (same as the Supabase rules were):
//   everyone: read active categories / universities / courses / subjects, exam notes, published papers in the catalogue
//   team (any role): read everything; add universities, courses, subjects, papers, Inbox items; change papers and Inbox
//   owner / admin: everything (including deleting, sections, exam notes, sources) and the search log
const PUBLIC_READ: Record<string, [string, unknown] | null> = { categories: ["active", true], bodies: ["active", true], programs: ["active", true], subjects: ["active", true], exam_notes: null, paper_catalog: ["published", true] };
const TEAM_ADD = new Set(["bodies", "programs", "subjects", "papers", "crawl_items"]), TEAM_CHANGE = new Set(["papers", "crawl_items"]);
const ADMIN_ONLY_READ = new Set(["search_log"]);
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
    if (s.rpc && hasCoreRpc(s.rpc)) {
      if (!RPCS.has(s.rpc)) return bad("Unknown function");
      const w = await who(req, s.rpc === "search_summary");
      if (s.rpc === "search_summary" && !isAdminRole(w)) return out({ data: [], error: null });
      return out(await coreRpc(s.rpc, s.args || {}, w?.uid || null));
    }
    if (s.table && CORE_ON && CORE_TABLES.has(s.table)) {
      if (!TABLES.has(s.table)) return bad("Unknown table");
      for (const f of s.filters || []) if (!COL.test(f.col)) return bad("Bad column");
      for (const o of s.order || []) if (!COL.test(o.col)) return bad("Bad column");
      const w = await who(req, true); const act = s.action || "select";
      const deny = () => out({ data: null, error: { message: "permission denied", code: "42501" } });
      // the team list and its log: owner / admin may look; only the owner changes the team; nobody edits the log or owners
      if (s.table === "admins") return deny();
      if (s.table === "team" || s.table === "team_log") {
        if (act === "select") { if (!isAdminRole(w)) return out({ data: [], error: null, count: 0 }); }
        else if (!(s.table === "team" && w?.role === "owner")) return deny();
        return out(await apply(d1For(w?.uid || null).from(s.table), s));
      }
      if (act === "select") {
        if (!isStaff(w)) {
          if (!(s.table in PUBLIC_READ)) return out({ data: [], error: null, count: 0 });
          const f = PUBLIC_READ[s.table]; if (f) s.filters = [...(s.filters || []), { op: "eq", col: f[0], val: f[1] }];
        } else if (ADMIN_ONLY_READ.has(s.table) && !isAdminRole(w)) return out({ data: [], error: null, count: 0 });
      } else if (!isAdminRole(w)) {
        const ok = isStaff(w) && ((act === "insert" && TEAM_ADD.has(s.table)) || (act === "update" && TEAM_CHANGE.has(s.table)) || (act === "upsert" && TEAM_ADD.has(s.table) && TEAM_CHANGE.has(s.table)));
        if (!ok) return deny();
      }
      return out(await apply(d1For(w?.uid || null).from(s.table), s));
    }
    if (s.rpc) {
      if (!RPCS.has(s.rpc)) return bad("Unknown function");
      const r = await sb.rpc(s.rpc, s.args || {});
      return out(r);
    }
    if (!s.table || !TABLES.has(s.table)) return bad("Unknown table");
    for (const f of s.filters || []) if (!COL.test(f.col)) return bad("Bad column");
    for (const o of s.order || []) if (!COL.test(o.col)) return bad("Bad column");
    return out(await apply(sb.from(s.table), s));
  } catch (e) {
    return NextResponse.json({ data: null, error: { message: (e as Error).message } }, { status: 500 });
  }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function apply(t: any, s: Spec) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q: any;
    const opts = s.count ? { count: s.count, head: !!s.head } : undefined;
    switch (s.action || "select") {
      case "select": q = t.select(s.columns || "*", opts); break;
      case "insert": q = t.insert(s.values as never, opts); break;
      case "update": q = t.update(s.values as never, opts); break;
      case "upsert": q = t.upsert(s.values as never, { ...(s.onConflict ? { onConflict: s.onConflict } : {}), ...(s.ignoreDuplicates ? { ignoreDuplicates: true } : {}), ...(opts || {}) }); break;
      case "delete": q = t.delete(opts); break;
      default: throw new Error("Bad action");
    }
    if (s.action && s.action !== "select" && s.returning) q = q.select(s.columns || "*");
    for (const f of s.filters || []) q = f.op === "in" ? q.in(f.col, f.val as unknown[]) : q[f.op](f.col, f.val);
    for (const o of s.order || []) q = q.order(o.col, { ascending: o.ascending ?? true, ...(o.nullsFirst !== undefined ? { nullsFirst: o.nullsFirst } : {}) });
    if (s.range) q = q.range(s.range[0], s.range[1]); else if (s.limit) q = q.limit(s.limit);
    if (s.single === "single") q = q.single(); else if (s.single === "maybe") q = q.maybeSingle();
    return await q;
}
function out(r: { data: unknown; error: { message: string; code?: string } | null; count?: number | null }) {
  return NextResponse.json({ data: r.data ?? null, error: r.error ? { message: r.error.message, code: r.error.code } : null, count: r.count ?? null }, { headers: { "cache-control": "no-store" } });
}
