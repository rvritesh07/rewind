import { NextResponse } from "next/server";
import { userOf } from "@/lib/aiServer";
import { grantAd, ticketFor, usePass } from "@/lib/passes";
import { isPlus, plusFromCookie } from "@/lib/plus";
import { ADS_ON, REWARDS, type Pass } from "@/lib/passRule";
import { UUID } from "@/lib/util";

// POST {kind: "revi" | "dl", paper, ad?} — opens a paper (one of today's free ones), or, after a short ad, unlocks it.
// "ad" counts only while there are ads (ADS_ON): until then it is read as a plain ask, so saying it unlocks nothing extra.
// Counted per account, on any device. Answers {ok, via, n, of}, and for a download the ticket its link needs (t).
export const dynamic = "force-dynamic";
const H = { "cache-control": "no-store" };
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { kind?: string; paper?: string; ad?: boolean };
  const kind = b.kind === "revi" ? "revi" : b.kind === "dl" ? "dl" : null; const paper = String(b.paper || "").toLowerCase();
  if (!kind || !UUID.test(paper)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const uid = await userOf(req); if (!uid) return NextResponse.json({ error: "Sign in", signin: true }, { status: 401, headers: H });
  let p: Pass;
  if (!REWARDS) p = { ok: true, n: 0, of: 0 };
  else if ((await plusFromCookie(req, uid)) || (await isPlus(uid))) p = { ok: true, via: "plus", n: 0, of: 0 };
  else if (b.ad && ADS_ON) { if (!(await grantAd(`u:${uid}`, kind, paper))) return NextResponse.json({ ok: false, error: "Too many today" }, { status: 429, headers: H }); p = { ok: true, via: "ad", n: 0, of: 0 }; }
  else p = await usePass(`u:${uid}`, kind, paper);
  return NextResponse.json({ ...p, ...(p.ok && kind === "dl" ? { t: await ticketFor(paper) } : {}) }, { headers: H });
}
