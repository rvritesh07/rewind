// One database request from the browser, as plain data. The browser builds it (lib/db/client.ts); only our server
// (app/api/db) runs it. Today the server runs it on Supabase as the signed-in student (same rules as before);
// later the same requests run on Cloudflare D1 — the browser code won't change.
export type Filter = { op: "eq" | "neq" | "in" | "is" | "ilike" | "gte" | "gt" | "lte" | "lt"; col: string; val: unknown };
export type Spec = {
  table?: string; rpc?: string; args?: Record<string, unknown>;
  action?: "select" | "insert" | "update" | "upsert" | "delete";
  columns?: string;                 // select(...) — also the returning columns after a write
  returning?: boolean;              // .insert(...).select()
  values?: unknown;                 // insert / update / upsert payload
  onConflict?: string; ignoreDuplicates?: boolean;
  filters?: Filter[];
  order?: { col: string; ascending?: boolean; nullsFirst?: boolean }[];
  limit?: number; range?: [number, number];
  single?: "single" | "maybe";
  count?: "exact"; head?: boolean;
};
export type Result<T = unknown> = { data: T | null; error: { message: string; code?: string } | null; count?: number | null };

// tables and functions the browser may ask for (each still guarded by the database's own rules)
export const TABLES = new Set(["admins", "announcements", "bodies", "categories", "crawl_items", "crawl_sources", "exam_notes", "paper_catalog", "paper_requests",
  "papers", "programs", "saved_papers", "search_log", "subjects", "team", "team_log", "upload_notices"]);
export const RPCS = new Set(["my_role", "my_uploads", "my_upload_stats", "team_joined", "is_admin", "papers_by_ids", "merge_saved"]);
