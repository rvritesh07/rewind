// Rewind's guides (/guides): articles made from Rewind's own data — the questions that come back year after year in a
// subject, a university's whole collection, an exam season's papers — so students searching Google for these find a
// real answer that leads to real papers. Made by a daily job (scripts/guides.ts) as "pending"; Ritesh gets each one on
// his phone and publishes or skips it (signed links, app/api/guides). Only published guides are shown and listed.
import { createHmac } from "node:crypto";
import { d1All, d1One, d1Run } from "./d1";

export type GuideKind = "repeated" | "university" | "season";
export type GuideLink = { label: string; href: string; note?: string };
export type GuideData = {
  intro: string;                                   // 2–3 sentences written from the facts below
  faq?: { q: string; a: string }[];
  stats?: { n: string; label: string }[];          // "42" · "papers"
  repeats?: { text: string; years: number[]; links: GuideLink[] }[]; // kind "repeated"
  lists?: { title: string; items: GuideLink[] }[]; // courses, universities, papers…
  more?: GuideLink;                                // the site's own list page for all of it
};
export type Guide = { slug: string; kind: GuideKind; title: string; description: string; subject_id: string | null; body_id: string | null; data: GuideData; status: "pending" | "published" | "skipped"; created_at: string; published_at: string | null };

export const GUIDES_TABLE = "CREATE TABLE IF NOT EXISTS guides (slug TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, subject_id TEXT, body_id TEXT, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), published_at TEXT)";
let made = false;
const ready = async () => { if (!made) { await d1Run(GUIDES_TABLE); made = true; } };
const parse = (r: Record<string, unknown>): Guide => ({ ...(r as unknown as Guide), data: JSON.parse(String(r.data || "{}")) as GuideData });

export async function getGuide(slug: string): Promise<Guide | null> {
  if (!/^[a-z0-9-]{3,120}$/.test(slug)) return null;
  await ready(); const r = await d1One<Record<string, unknown>>("SELECT * FROM guides WHERE slug = ?", [slug]);
  return r ? parse(r) : null;
}
export async function listGuides(limit = 200): Promise<Pick<Guide, "slug" | "kind" | "title" | "description" | "published_at">[]> {
  await ready();
  return d1All("SELECT slug, kind, title, description, published_at FROM guides WHERE status = 'published' ORDER BY published_at DESC LIMIT ?", [limit]);
}

/** The key in Ritesh's preview / publish / skip links: only the job (which holds DATA_SYNC_KEY) can make them. */
export function guideSig(slug: string, act: "view" | "publish" | "skip") {
  const k = (process.env.DATA_SYNC_KEY || "").trim(); if (!k) return "";
  return createHmac("sha256", k).update(`guide:${act}:${slug}`).digest("hex").slice(0, 24);
}
export const sigOk = (slug: string, act: "view" | "publish" | "skip", s: string | null | undefined) => !!s && s === guideSig(slug, act);
