// "This visitor passed Cloudflare Turnstile" pass, kept in a signed HttpOnly cookie. Works in the edge middleware and in API routes.
/** The visitor's network address, as Cloudflare saw it. Never x-real-ip / x-forwarded-for: a visitor can send those
 *  themselves, and a made-up address each time would slip past every per-network limit. */
export const ipOf = (req: Request) => req.headers.get("cf-connecting-ip") || "unknown";
export const HUMAN_COOKIE = "rw_h";
export const HUMAN_FLAG = "rw_hv"; // readable by the page: tells it no check is needed right now
export const HUMAN_TTL = 12 * 3600; // seconds

export const turnstileOn = () => Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

const enc = new TextEncoder();
async function key() {
  return crypto.subtle.importKey("raw", enc.encode(`rw-human:${process.env.TURNSTILE_SECRET_KEY || ""}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function sig(data: string) { return b64(await crypto.subtle.sign("HMAC", await key(), enc.encode(data))); }
// The pass is tied to the browser (user agent) it was issued to, so copying the cookie into a script doesn't carry over cleanly.
const uaTag = (ua: string) => ua.replace(/[^a-z]/gi, "").slice(0, 40).toLowerCase();

export async function makePass(ua: string) {
  const exp = Math.floor(Date.now() / 1000) + HUMAN_TTL; const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const body = `${exp}.${id}`; return `${body}.${await sig(`${body}.${uaTag(ua)}`)}`;
}
// Returns the pass id when valid, otherwise null.
export async function checkPass(v: string | undefined, ua: string): Promise<string | null> {
  if (!v) return null; const [exp, id, s] = v.split("."); if (!exp || !id || !s) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return (await sig(`${exp}.${id}.${uaTag(ua)}`)) === s ? id : null;
}

export async function verifyTurnstile(token: string, ip?: string | null) {
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY || "", response: token.slice(0, 2048) });
  if (ip) body.set("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, cache: "no-store" });
    const j = (await r.json()) as { success?: boolean; hostname?: string; "error-codes"?: string[] };
    return { ok: !!j.success, codes: j["error-codes"] || [] };
  } catch { return { ok: false, codes: ["network"] }; }
}

// Known AI crawlers, scrapers and bulk-download tools. Search engines (Googlebot, Bingbot) stay allowed so students can find us.
// also SEO-data crawlers: they read every page (each one built by the server, spending its CPU allowance) and bring no students
export const AI_BOTS = /ClaudeBot|anthropic-ai|CCBot|GoogleOther|Google-CloudVertexBot|Gemini|Bytespider|TikTokSpider|Amazonbot|FacebookBot|meta-externalagent|meta-externalfetcher|Diffbot|cohere-ai|cohere-training-data-crawler|YouBot|AI2Bot|Ai2Bot-Dolma|omgili|omgilibot|ImagesiftBot|Timpibot|VelenPublicWebCrawler|Webzio|PetalBot|DataForSeoBot|Scrapy|img2dataset|Kangaroo Bot|PanguBot|Sidetrade|ISSCyberRiskCrawler|QualifiedBot|Brightbot|FirecrawlAgent|SemrushBot-OCOB|magpie-crawler|NovaAct|iaskspider|Factset_spyderbot|SBIntuitionsBot|Crawlspace|LinerBot|Andibot|bigsur\.ai|EchoboxBot|wpbot|Cotoyogi|Spider|crawler4j|archive\.org_bot|ia_archiver|HTTrack|WebCopier|WebZIP|Offline Explorer|SiteSnagger|teleport|Wget|AhrefsBot|MJ12bot|DotBot|BLEXBot|Barkrowler|serpstatbot|SeekportBot|AwarioBot|MegaIndex|ZoominfoBot/i;
// Script clients and headless browsers: never allowed to open or download papers.
export const TOOLS = /curl|wget|python|aiohttp|httpx|requests|scrapy|go-http-client|node-fetch|undici|axios|got\/|okhttp|java\/|libwww|lwp::|perl|php|ruby|httpclient|postman|insomnia|HeadlessChrome|PhantomJS|puppeteer|playwright|selenium|webdriver|electron|Lighthouse|aria2/i;
