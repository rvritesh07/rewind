import { NextResponse } from "next/server";
import { runDigest, weeklyEmail } from "@/lib/digest";
import { dailyPush } from "@/lib/pushServer";
import { isSyncKey } from "@/lib/d1";
import { who } from "@/lib/whoServer";

// Called once a day by the Cloudflare data service (its cron): the day's notification, and on Sundays the week's
// email. The notification goes to everyone with notifications on; the email to every account.
// An admin can also run it by hand — { test: true } sends only to themselves, which is how you check the wording
// before a real run reaches everyone.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { test?: boolean; email?: boolean; push?: boolean; dryRun?: boolean; all?: boolean; mailAll?: boolean };
  const cron = await isSyncKey(req.headers.get("x-sync-key"));
  const w = cron ? null : await who(req, true);
  if (!cron && w?.role !== "owner" && w?.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    if (cron) return NextResponse.json(await runDigest());
    // by hand: the admin says which half to run, and "test" keeps it to their own account
    const only = body.test ? w!.uid : undefined;
    const out: Record<string, unknown> = {};
    // a test that reaches nobody must say why, or it looks the same as a test that worked
    if (only) {
      const { d1One } = await import("@/lib/d1"); const { findById } = await import("@/lib/auth"); const { optedOut, mailOn } = await import("@/lib/mail");
      const u = await findById(only);
      out.you = {
        phones: (await d1One<{ n: number }>("SELECT COUNT(*) n FROM push_subs WHERE user_id = ?", [only]))?.n ?? 0,
        email: u?.email ? `${u.email.slice(0, 2)}…@${u.email.split("@")[1]}` : null,
        unsubscribed: u?.email ? await optedOut(u.email) : null,
        mailWorking: mailOn(),
      };
    }
    // "who would get one today?" — counts only, sends nothing — and how the last automatic run went
    if (body.dryRun) {
      const { dailySubs } = await import("@/lib/pushServer"); const { weekTo } = await import("@/lib/digest"); const { d1One } = await import("@/lib/d1");
      out.wouldGetNotified = new Set((await dailySubs()).map((x) => x.user_id)).size;
      out.wouldGetEmail = (await weekTo()).length;
      const last = await d1One<{ v: string }>("SELECT v FROM d1_meta WHERE k = 'digest'"); out.last = last ? JSON.parse(last.v) : null;
      return NextResponse.json(out);
    }
    // one more notification to everyone with them on, now ("all" is only ever sent after the admin confirms)
    if (body.all) return NextResponse.json({ push: await dailyPush(undefined, true) });
    // this week's email to every account, now: up to 200 a call ("more" says to call again), never twice to one person in a day
    if (body.mailAll) return NextResponse.json({ email: await weeklyEmail() });
    if (!only) return NextResponse.json({ error: "Say test, dryRun or all" }, { status: 400 });
    if (body.push !== false) out.push = await dailyPush(only);
    if (body.email) out.email = await weeklyEmail(only);
    return NextResponse.json(out);
  } catch (e) { console.error("digest", (e as Error).message); return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
