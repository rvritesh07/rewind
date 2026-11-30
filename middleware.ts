import { NextResponse, type NextRequest } from "next/server";
import { AI_BOTS, TOOLS, HUMAN_COOKIE, checkPass, turnstileOn } from "@/lib/human";

// 1. AI crawlers / scrapers: blocked everywhere (robots.txt stays readable so they can see they're not welcome).
// 2. Paper files, downloads, uploads and requests: only for real browsers that passed Cloudflare Turnstile.
const GATED = /^\/api\/(file|download|upload|request|storage\/presign)(\/|$)/;
const NOAI = "noai, noimageai, noarchive";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl; const ua = req.headers.get("user-agent") || "";
  if (pathname === "/robots.txt") return NextResponse.next();
  if (AI_BOTS.test(ua)) return new NextResponse("Automated access is not allowed on Rewind.", { status: 403, headers: { "x-robots-tag": NOAI } });

  // Our own GitHub jobs and admin tools call with the service key: not a visitor, no check.
  const auth = req.headers.get("authorization") || "";
  // keys compared without surrounding spaces or line breaks (a pasted secret often carries one)
  for (const svc of [process.env.DATA_SYNC_KEY]) if (svc?.trim() && auth.trim() === `Bearer ${svc.trim()}`) return NextResponse.next();

  if (GATED.test(pathname)) {
    if (!ua || TOOLS.test(ua)) return new NextResponse("Please open Rewind in a browser.", { status: 403 });
    if (turnstileOn() && !(await checkPass(req.cookies.get(HUMAN_COOKIE)?.value, ua))) {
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
export const config = { matcher: ["/((?!_next/static|_next/image|icons/|sky/|favicon|sw.js|manifest.webmanifest|offline.html|api/status|.*\\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|css|js|map|webmanifest)$).*)"] };
