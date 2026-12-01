import type { MetadataRoute } from "next";
import { getAllIds, getFacets, getIndexIds } from "@/lib/data";
import { SITE } from "@/lib/site";
import { listPaths } from "@/lib/listPath";
import type { Facet } from "@/lib/types";

export const revalidate = 3600;
export const dynamic = "force-dynamic";
// Next writes these URLs into the XML as they are, so "&" between filters has to be escaped here.
// lists at their readable addresses (/pyq/skmu/bca)
const P = (facets: Facet[]) => listPaths(facets);
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // ids from the cached paper list (no reads); the database's own list (~36k reads, it pages by OFFSET) only if that fails
  const [cached, facets] = await Promise.all([getIndexIds(), getFacets()]);
  const ids: { id: string; created_at?: string }[] = cached?.length ? cached.map((id) => ({ id })) : await getAllIds();
  // every board, every class/course and every subject gets its own list page, so search engines can find the lists too
  const lists = new Set<string>(); const paths = P(facets);
  for (const f of facets) for (const ids of [{ body: f.body_id }, { body: f.body_id, program: f.program_id }, { body: f.body_id, program: f.program_id, subject: f.subject_id }]) {
    const c = paths.path(ids); if (c) lists.add(c);
  }
  return [
    { url: SITE.url, changeFrequency: "daily", priority: 1 },
    { url: `${SITE.url}/papers`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE.url}/leaderboard`, changeFrequency: "daily", priority: 0.5 },
    ...["about", "contact", "upload", "plus", "privacy", "terms", "refunds", "shipping", "removal"].map((p) => ({ url: `${SITE.url}/${p}`, changeFrequency: "monthly" as const, priority: 0.3 })),
    ...[...lists].map((q) => ({ url: `${SITE.url}${q}`, changeFrequency: "weekly" as const, priority: q.split("/").length > 4 ? 0.6 : 0.8 })),
    ...ids.map((p) => ({ url: `${SITE.url}/paper/${p.id}`, ...(p.created_at ? { lastModified: p.created_at } : {}), priority: 0.7 })),
  ];
}
