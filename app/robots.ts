import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
// Search engines may index the site so students can find it. AI training/answer crawlers may not touch anything
// (they're also blocked at the server, see middleware.ts).
const AI = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "Claude-Web", "Claude-User", "Claude-SearchBot", "anthropic-ai", "CCBot", "Google-Extended", "GoogleOther", "Google-CloudVertexBot", "PerplexityBot", "Perplexity-User", "Bytespider", "Amazonbot", "Applebot-Extended", "FacebookBot", "meta-externalagent", "meta-externalfetcher", "Diffbot", "cohere-ai", "cohere-training-data-crawler", "YouBot", "AI2Bot", "Ai2Bot-Dolma", "omgili", "omgilibot", "ImagesiftBot", "Timpibot", "PetalBot", "Scrapy", "img2dataset", "MistralAI-User", "DuckAssistBot", "FirecrawlAgent", "TikTokSpider", "PanguBot", "Kangaroo Bot", "Webzio-Extended", "iaskspider", "ia_archiver", "archive.org_bot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "BLEXBot", "Barkrowler", "serpstatbot", "SeekportBot", "AwarioBot", "DataForSeoBot"];
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI, disallow: "/" },
      { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/verify", "/account"] },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
