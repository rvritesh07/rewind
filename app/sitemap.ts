import type { MetadataRoute } from "next";
import { getAllIds } from "@/lib/data";
import { SITE } from "@/lib/site";

export const revalidate = 3600;
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const ids = await getAllIds();
  return [
    { url: SITE.url, changeFrequency: "daily", priority: 1 },
    { url: `${SITE.url}/papers`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE.url}/leaderboard`, changeFrequency: "daily", priority: 0.5 },
    ...ids.map((p) => ({ url: `${SITE.url}/paper/${p.id}`, lastModified: p.created_at, priority: 0.7 })),
  ];
}
