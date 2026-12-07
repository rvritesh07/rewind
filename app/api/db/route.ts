import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getPapersByIds } from "@/lib/data";
import { FILTER_OPS, RPCS, TABLES, type Spec } from "@/lib/db/spec";
import { CORE_TABLES, coreRpc, d1For, hasCoreRpc } from "@/lib/coreDb";
import { isAdminRole, isStaff, who } from "@/lib/whoServer";
import { publicError } from "@/lib/publicError";

// Runs a browser's database request (lib/db/client.ts) as that signed-in person, on Cloudflare D1: the access rules
// are checked here (team roles), and the activity log / notifications are written as the change is made.
// Who may do what:
//   everyone: read active categories / universities / courses / subjects, exam notes, published papers in the catalogue
//   team (any role): read everything; add universities, courses, subjects, papers, Inbox items; change papers and Inbox
//   owner / admin: everything (including deleting, sections, exam notes, sources) and the search log
const PUBLIC_READ: Record<string, [string, unknown] | null> = { categories: ["active", true], bodies: ["active", true], programs: ["active", true], subjects: ["active", true], exam_notes: null, paper_catalog: ["published", true] };
const TEAM_ADD = new Set(["bodies", "programs", "subjects", "papers", "crawl_items"]), TEAM_CHANGE = new Set(["papers", "crawl_items"]);
const ADMIN_ONLY_READ = new Set(["search_log"]);
export const dynamic = "force-dynamic";
const COL = /^[a-z_][a-z0-9_]*$/;
const PUBLIC_MAX = 200;

export async function POST(req: Request) {
  const s = (await req.json().catch(() => null)) as Spec | null;
  const bad = (m: string) => NextResponse.json({ data: null, error: { message: m } }, { status: 400 });
  if (!s) return bad("Bad request");
  try {
    if (s.rpc && hasCoreRpc(s.rpc)) {
      if (!RPCS.has(s.rpc)) return bad("Unknown function");
      const w = await who(req, s.rpc === "search_summary");
      if (s.rpc === "search_summary" && !isAdminRole(w)) return out({ data: [], error: null });
      return out(await coreRpc(s.rpc, s.args || {}, w?.uid || null));
    }
    if (s.table && CORE_TABLES.has(s.table)) {
      if (!TABLES.has(s.table)) return bad("Unknown table");
      for (const f of s.filters || []) if (!COL.test(f.col) || !FILTER_OPS.has(f.op)) return bad("Bad filter");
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
          // a page at most and no counts: an unlimited read of a whole table, in a loop, would use up D1's daily reads
          s.count = undefined; s.head = undefined; s.range = undefined; s.limit = Math.min(Math.max(Number(s.limit) || PUBLIC_MAX, 1), PUBLIC_MAX);
        } else if (ADMIN_ONLY_READ.has(s.table) && !isAdminRole(w)) return out({ data: [], error: null, count: 0 });
      } else if (!isAdminRole(w)) {
        const ok = isStaff(w) && ((act === "insert" && TEAM_ADD.has(s.table)) || (act === "update" && TEAM_CHANGE.has(s.table)) || (act === "upsert" && TEAM_ADD.has(s.table) && TEAM_CHANGE.has(s.table)));
        if (!ok) return deny();
      }
      const r = await apply(d1For(w?.uid || null).from(s.table), s);
      // a paper, subject, class or board changed by the team: lists and search show it on the next view (the regular
      // check is every ~5 minutes, and a deleted paper's card stayed in search until then)
      if (act !== "select" && !r.error && CATALOG.has(s.table)) revalidateTag("catalog");
      return out(r);
    }
    // saved papers list: published papers by id, from the same D1 reader the pages use
    if (s.rpc === "papers_by_ids") return out({ data: await getPapersByIds(Array.isArray(s.args?.p_ids) ? (s.args!.p_ids as unknown[]).map(String).slice(0, 500) : []), error: null });
    return bad(s.rpc ? "Unknown function" : "Unknown table");
  } catch (e) {
    return NextResponse.json({ data: null, error: { message: publicError(e, "db") } }, { status: 503 });
  }
}
const CATALOG = new Set(["papers", "subjects", "programs", "bodies", "categories"]);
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
