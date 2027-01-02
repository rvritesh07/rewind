import { NextResponse, type NextRequest } from "next/server";
import { AI_BOTS, TOOLS, HUMAN_COOKIE, checkPass, turnstileOn } from "@/lib/human";

// 1. AI crawlers / scrapers: blocked everywhere (robots.txt stays readable so they can see they're not welcome).
// 2. Paper files, downloads, uploads and requests: only for real browsers that passed Cloudflare Turnstile.
//    A paper opened to read is let through to app/api/file, which allows a few an hour before it asks (lib/rateLimit).
const GATED = /^\/api\/(file|download|upload|request|storage\/presign)(\/|$)/;
const NOAI = "noai, noimageai, noarchive";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl; const ua = req.headers.get("user-agent") || "";
  // One address: rewindpyq.com. www goes to it; the old workers.dev address sends browsers through /moved.html (which
  // carries saved papers, language and look over — each address keeps its own) and search engines straight there.
  const host = (req.headers.get("host") || "").toLowerCase();
  if (host === "www.rewindpyq.com") return NextResponse.redirect(`https://rewindpyq.com${pathname}${req.nextUrl.search}`, 301);
  // a preview of the next version (dev-rewind-site.…workers.dev, made by site-preview.yml): works like the real site,
  // but search engines never index it
  if (/^[a-z0-9-]+-rewind-site\./.test(host)) { const res = NextResponse.next(); res.headers.set("x-robots-tag", "noindex, nofollow"); return res; }
  // the site check (uptime.yml) opens pages here on purpose: Bot Fight Mode on rewindpyq.com stops GitHub's machines
  if (host.endsWith(".workers.dev") && req.headers.get("x-site-check")) { const res = NextResponse.next(); res.headers.set("x-robots-tag", "noindex, nofollow"); return res; }
  if (host.endsWith(".workers.dev") && req.method === "GET" && !pathname.startsWith("/api/") && pathname !== "/moved.html" && pathname !== "/robots.txt") {
    if (/bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram/i.test(ua)) return NextResponse.redirect(`https://rewindpyq.com${pathname}${req.nextUrl.search}`, 301);
    const u = req.nextUrl.clone(); u.pathname = "/moved.html"; u.search = `?to=${encodeURIComponent(pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(u, 302);
  }
  if (pathname === "/robots.txt") return NextResponse.next();
  if (AI_BOTS.test(ua)) return new NextResponse("Automated access is not allowed on Rewind.", { status: 403, headers: { "x-robots-tag": NOAI } });

  // Our own GitHub jobs and admin tools call with the service key: not a visitor, no check.
  const auth = req.headers.get("authorization") || "";
  // keys compared without surrounding spaces or line breaks (a pasted secret often carries one)
  for (const svc of [process.env.DATA_SYNC_KEY]) if (svc?.trim() && auth.trim() === `Bearer ${svc.trim()}`) return NextResponse.next();

  if (GATED.test(pathname)) {
    if (!ua || TOOLS.test(ua)) return new NextResponse("Please open Rewind in a browser.", { status: 403 });
    if (pathname !== "/api/file" && turnstileOn() && !(await checkPass(req.cookies.get(HUMAN_COOKIE)?.value, ua))) {
      if (req.method === "GET") {
        const u = req.nextUrl.clone(); u.pathname = "/verify"; u.search = `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
        return NextResponse.redirect(u, 302);
      }
      return NextResponse.json({ error: "verify", message: "Please complete the quick check and try again." }, { status: 403 });
    }
  }
  const res = NextResponse.next(); res.headers.set("x-robots-tag", NOAI); return res;
}

// Not run for static files (pictures, fonts, scripts) or the outage check: each run spends the server's CPU allowance.
// .well-known is left alone: Google's Digital Asset Links checker (what stops the Android app showing a browser bar)
// fetches assetlinks.json with no browser user agent, which the tool check below would turn away.
export const config = { matcher: ["/((?!_next/static|_next/image|icons/|sky/|\\.well-known/|favicon|sw.js|manifest.webmanifest|offline.html|api/status|.*\\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|css|js|map|webmanifest)$).*)"] };
