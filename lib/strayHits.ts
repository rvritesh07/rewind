// Addresses robots keep asking for, answered before the site is woken (each page built costs processor time, and these
// two were ~34,000 a day): the removal form once per paper, and download links followed without a ticket.
const ID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", DL = new RegExp(`^/api/download/${ID}$`, "i"), ONE = new RegExp(`^${ID}$`, "i");
export function strayHit(req: Request): Response | null {
  const u = new URL(req.url); if (req.method !== "GET") return null;
  // an address copied with the marks around it ("**https://rewindpyq.com/**" in ChatGPT's answers): the page meant
  const clean = u.pathname.replace(/(?:[*)\]>"'`,.;]|%2A|%22|%3E|%60|%5D)+$/i, ""); if (clean !== u.pathname) return Response.redirect(`${u.origin}${clean || "/"}${u.search}`, 301);
  // the paper rides behind the # now, so the form is one page (old links still fill the email in)
  if (u.pathname === "/removal" && u.search) { const id = ONE.exec(u.searchParams.get("paper") || "")?.[1]; return Response.redirect(`${u.origin}/removal${id ? `#paper=${id}` : ""}`, 301); }
  // a style or script of an older version that is no longer kept: a plain "no", not a whole page saying so
  if (u.pathname.startsWith("/_next/static/")) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  // no ticket and never passed the human check: the paper's page is where a download starts. By script, so a robot stops here
  const id = DL.exec(u.pathname)?.[1];
  if (id && !u.searchParams.has("t") && !u.searchParams.has("count") && !/(?:^|;\s*)rw_hv=1/.test(req.headers.get("cookie") || ""))
    return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Opening your paper</title><script>location.replace("/paper/${id}?gate=dl")</script><p style="font:16px system-ui;text-align:center;margin-top:20vh">Opening your paper…</p>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  return null;
}
