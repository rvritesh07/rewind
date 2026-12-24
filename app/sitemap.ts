import type { MetadataRoute } from "next";
import { getAllIds, getFacets, getIndexIds } from "@/lib/data";
import { SITE } from "@/lib/site";
import { listPaths } from "@/lib/listPath";
import type { Facet } from "@/lib/types";
import { listGuides } from "@/lib/guides";

export const revalidate = 3600;
export const dynamic = "force-dynamic";
// Next writes these URLs into the XML as they are, so "&" between filters has to be escaped here.
// lists at their readable addresses (/pyq/skmu/bca)
const P = (facets: Facet[]) => listPaths(facets);
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // every paper with the date it was added (so search engines see what's new); kept an hour, ~one read per paper an hour
  // (fine on the Workers Paid plan). The cached paper list (no dates) only if that read fails.
  const [dated, facets, guides] = await Promise.all([getAllIds(), getFacets(), listGuides(1000).catch(() => [])]);
  const ids: { id: string; created_at?: string }[] = dated.length ? dated : ((await getIndexIds()) || []).map((id) => ({ id }));
  // every board, every class/course and every subject gets its own list page, so search engines can find the lists too
  const lists = new Set<string>(); const paths = P(facets);
  for (const f of facets) for (const ids of [{ body: f.body_id }, { body: f.body_id, program: f.program_id }, { body: f.body_id, program: f.program_id, subject: f.subject_id }]) {
    const c = paths.path(ids); if (c) lists.add(c);
  }
  return [
    { url: SITE.url, changeFrequency: "daily", priority: 1 },
    { url: `${SITE.url}/papers`, changeFrequency: "daily", priority: 0.9 },
    ...(guides.length ? [{ url: `${SITE.url}/guides`, changeFrequency: "weekly" as const, priority: 0.7 }] : []),
    ...guides.map((g) => ({ url: `${SITE.url}/guides/${g.slug}`, ...(g.published_at ? { lastModified: g.published_at } : {}), priority: 0.8 })),
    { url: `${SITE.url}/leaderboard`, changeFrequency: "daily", priority: 0.5 },
    ...["about", "faq", "contact", "upload", "request", "plus", "privacy", "terms", "refunds", "shipping", "removal"].map((p) => ({ url: `${SITE.url}/${p}`, changeFrequency: "monthly" as const, priority: 0.3 })),
    ...[...lists].map((q) => ({ url: `${SITE.url}${q}`, changeFrequency: "weekly" as const, priority: q.split("/").length > 4 ? 0.6 : 0.8 })),
    ...ids.map((p) => ({ url: `${SITE.url}/paper/${p.id}`, ...(p.created_at ? { lastModified: p.created_at.replace(" ", "T").replace(/(T[\d:]+)$/, "$1Z") } : {}), priority: 0.7 })),
  ];
}
