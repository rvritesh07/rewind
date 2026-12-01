import { NextResponse } from "next/server";
import { userOf } from "@/lib/aiServer";
import { grantAd, usePass, visitorOf } from "@/lib/passes";
import { isPlus, plusFromCookie } from "@/lib/plus";
import { REWARDS, type PassKind } from "@/lib/passRule";
import { UUID } from "@/lib/util";

// POST {kind: "revi" | "dl", paper, ad?} — opens a paper (one of today's free ones), or, after a short ad, unlocks it.
// Revi is per signed-in student; downloads are per visitor (a cookie). Answers {ok, via, n, of}.
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { kind?: string; paper?: string; ad?: boolean };
  const kind = b.kind === "revi" ? "revi" : b.kind === "dl" ? "dl" : null; const paper = String(b.paper || "");
  if (!kind || !UUID.test(paper)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  if (!REWARDS) return NextResponse.json({ ok: true, n: 0, of: 0 });
  let who = "", cookie: string | undefined;
  if (kind === "revi") { const uid = await userOf(req); if (!uid) return NextResponse.json({ error: "Sign in", signin: true }, { status: 401 }); if (await isPlus(uid)) return NextResponse.json({ ok: true, via: "plus", n: 0, of: 0 }); who = `u:${uid}`; }
  else { if (await plusFromCookie(req)) return NextResponse.json({ ok: true, via: "plus", n: 0, of: 0 }); ({ who, cookie } = visitorOf(req)); }
  const res = b.ad
    ? (await grantAd(who, kind as PassKind, paper) ? NextResponse.json({ ok: true, via: "ad" }) : NextResponse.json({ ok: false, error: "Too many today" }, { status: 429 }))
    : NextResponse.json(await usePass(who, kind as PassKind, paper));
  res.headers.set("cache-control", "no-store");
  if (cookie) res.headers.append("set-cookie", cookie);
  return res;
}
