import type { MetadataRoute } from "next";
import { getAllIds, getFacets } from "@/lib/data";
import { SITE } from "@/lib/site";

export const revalidate = 3600;
export const dynamic = "force-dynamic";
// Next writes these URLs into the XML as they are, so "&" between filters has to be escaped here.
const list = (q: string) => `${SITE.url}/papers?${q.replace(/&/g, "&amp;")}`;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [ids, facets] = await Promise.all([getAllIds(), getFacets()]);
  // every board, every class/course and every subject gets its own list page, so search engines can find the lists too
  const lists = new Set<string>();
  for (const f of facets) {
    lists.add(`body=${f.body_id}`);
    lists.add(`body=${f.body_id}&program=${f.program_id}`);
    lists.add(`body=${f.body_id}&program=${f.program_id}&subject=${f.subject_id}`);
  }
  return [
    { url: SITE.url, changeFrequency: "daily", priority: 1 },
    { url: `${SITE.url}/papers`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE.url}/leaderboard`, changeFrequency: "daily", priority: 0.5 },
    ...["about", "upload", "privacy", "terms", "removal"].map((p) => ({ url: `${SITE.url}/${p}`, changeFrequency: "monthly" as const, priority: 0.3 })),
    ...[...lists].map((q) => ({ url: list(q), changeFrequency: "weekly" as const, priority: q.includes("subject=") ? 0.6 : 0.8 })),
    ...ids.map((p) => ({ url: `${SITE.url}/paper/${p.id}`, lastModified: p.created_at, priority: 0.7 })),
  ];
}
