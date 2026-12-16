import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
// /api/file (a published paper's PDF) is open to search engines so they can read the paper itself, and /api/thumb
// (the picture of a paper's first page) so those pictures can be found in image search — everything else under /api/
// is an action or private. Blocking the thumbnails left every paper page with no indexable image at all.
// Search engines may index the site so students can find it, and so may AI *search* bots (ChatGPT search, Perplexity,
// Claude, DuckDuckGo answers): they quote a page and link back to it. AI *training* crawlers and scrapers may not touch
// anything (they're also blocked at the server, see middleware.ts). Allowed by choice, so Rewind can show up in their
// answers: GPTBot (OpenAI), Claude-Web (Anthropic), Google-Extended (Gemini) and Applebot-Extended (Apple Intelligence).
const AI = ["ClaudeBot", "anthropic-ai", "CCBot", "GoogleOther", "Google-CloudVertexBot", "Bytespider", "Amazonbot", "FacebookBot", "meta-externalagent", "meta-externalfetcher", "Diffbot", "cohere-ai", "cohere-training-data-crawler", "YouBot", "AI2Bot", "Ai2Bot-Dolma", "omgili", "omgilibot", "ImagesiftBot", "Timpibot", "PetalBot", "Scrapy", "img2dataset", "FirecrawlAgent", "TikTokSpider", "PanguBot", "Kangaroo Bot", "Webzio-Extended", "iaskspider", "ia_archiver", "archive.org_bot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "BLEXBot", "Barkrowler", "serpstatbot", "SeekportBot", "AwarioBot", "DataForSeoBot"];
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI, disallow: "/" },
      { userAgent: "*", allow: ["/", "/api/file", "/api/thumb"], disallow: ["/admin", "/api/", "/verify", "/account"] },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
