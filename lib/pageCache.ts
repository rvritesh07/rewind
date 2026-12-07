// A page for someone not signed in is the same for everyone with the same language and look, so it's kept 2 minutes
// at each Cloudflare location: Google and new visitors skip the 1–2 s render. Per deploy (old pages name old scripts).
const NOCACHE = /^\/(api|admin|account|upload|verify|plus|saved|_next)(\/|$)/;
const cookie = (req: Request, k: string) => (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${k}=([^;]*)`))?.[1] || "";
export function pageKey(req: Request, env: { CF_VERSION?: { id: string } }): Request | null {
  const u = new URL(req.url), h = req.headers;
  if (req.method !== "GET" || NOCACHE.test(u.pathname) || u.searchParams.has("_rsc") || h.has("rsc") || h.has("next-router-prefetch") || h.has("authorization") || cookie(req, "rw_me")) return null;
  u.searchParams.set("__v", `${env.CF_VERSION?.id || ""}.${cookie(req, "lang") === "hi" ? "hi" : "en"}.${cookie(req, "look")}`);
  return new Request(u.toString());
}
