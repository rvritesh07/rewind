import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
// /api/file (a published paper's PDF) is open to search engines so they can read the paper itself; everything else
// under /api/ is an action or private. /api/thumb stays shut: a picture that isn't drawn yet is drawn on the spot by
// the paid container (workers/site/worker.ts), so letting a crawler walk 20,000 of them would wake it all day.
// Search engines may index the site so students can find it, and so may AI *search* bots (ChatGPT search, Perplexity,
// Claude, DuckDuckGo answers): they quote a page and link back to it. AI *training* crawlers and scrapers may not touch
// anything (they're also blocked at the server, see middleware.ts). Allowed by choice, so Rewind can show up in their
// answers: GPTBot (OpenAI), Claude-Web (Anthropic), Google-Extended (Gemini) and Applebot-Extended (Apple Intelligence).
const AI = ["ClaudeBot", "anthropic-ai", "CCBot", "GoogleOther", "Google-CloudVertexBot", "Bytespider", "Amazonbot", "FacebookBot", "meta-externalagent", "meta-externalfetcher", "Diffbot", "cohere-ai", "cohere-training-data-crawler", "YouBot", "AI2Bot", "Ai2Bot-Dolma", "omgili", "omgilibot", "ImagesiftBot", "Timpibot", "PetalBot", "Scrapy", "img2dataset", "FirecrawlAgent", "TikTokSpider", "PanguBot", "Kangaroo Bot", "Webzio-Extended", "iaskspider", "ia_archiver", "archive.org_bot", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "BLEXBot", "Barkrowler", "serpstatbot", "SeekportBot", "AwarioBot", "DataForSeoBot"];
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI, disallow: "/" },
      { userAgent: "*", allow: ["/", "/api/file"], disallow: ["/admin", "/api/", "/verify", "/account"] },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
