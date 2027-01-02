import { AI_BOTS } from "./human";
// A page for someone not signed in is the same for everyone with the same language and look, so it's kept at each
// Cloudflare location: Google and new visitors skip the 1–2 s render. Per deploy (old pages name old scripts). Papers and
// their lists 30 minutes (a new paper shows to signed-out visitors that much later at most), everything else 2. A "not
// found" or a search (both noindex) also 2: a moment's trouble in the database must not stay on a paper's page.
const LONG = /^\/(?:$|(?:paper|pyq|papers|guides|removal)(?:\/|$))/;
export const pageTtl = (path: string, html: string) => (LONG.test(path) && !/noindex|NEXT_HTTP_ERROR/.test(html) ? 1800 : 120);
const NOCACHE = /^\/(api|admin|account|upload|verify|plus|saved|_next)(\/|$)/;
const cookie = (req: Request, k: string) => (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${k}=([^;]*)`))?.[1] || "";
export function pageKey(req: Request, env: { CF_VERSION?: { id: string } }): Request | null {
  const u = new URL(req.url), h = req.headers;
  if (AI_BOTS.test(h.get("user-agent") || "")) return null; // blocked robots: middleware.ts turns them away, a kept page would let them in
  if (req.method !== "GET" || NOCACHE.test(u.pathname) || u.searchParams.has("_rsc") || h.has("rsc") || h.has("next-router-prefetch") || h.has("authorization") || cookie(req, "rw_me")) return null;
  // where the visit came from ("?utm_source=chatgpt.com" on most of them) is read in the browser, never by the page
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "fbclid", "gclid"]) u.searchParams.delete(k);
  u.searchParams.set("__v", `${env.CF_VERSION?.id || ""}.${cookie(req, "lang") === "hi" ? "hi" : "en"}.${cookie(req, "look")}`);
  return new Request(u.toString());
}
