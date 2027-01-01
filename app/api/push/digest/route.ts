import { NextResponse } from "next/server";
import { runDigest, runOccasion } from "@/lib/digest";
import { dailyPush } from "@/lib/pushServer";
import { d1One, isSyncKey } from "@/lib/d1";
import { who } from "@/lib/whoServer";

// Called once a day by the Cloudflare data service (its cron): the day's notification, the Plus reminders, and on Sundays and Wednesdays an
// email; and once in the morning ({ occasion: true }) for an email with that day's date, like New Year. The notification goes to everyone with notifications on; the email to every account.
// An admin can also run it by hand — { test: true } sends only to themselves, which is how you check the wording
// before a real run reaches everyone.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { test?: boolean; dryRun?: boolean; all?: boolean; occasion?: boolean };
  const cron = await isSyncKey(req.headers.get("x-sync-key"));
  const w = cron ? null : await who(req, true);
  if (!cron && w?.role !== "owner" && w?.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    if (cron) return NextResponse.json(await (body.occasion ? runOccasion() : runDigest()));
    // by hand, the notification only (emails: app/api/admin/mails); "test" keeps it to the admin's own account
    const only = body.test ? w!.uid : undefined;
    // "who would get one today?" — counts only, sends nothing — and how the last automatic run went
    if (body.dryRun) {
      const out: Record<string, unknown> = {};
      const { dailySubs } = await import("@/lib/pushServer");
      out.wouldGetNotified = new Set((await dailySubs()).map((x) => x.user_id)).size;
      const last = await d1One<{ v: string }>("SELECT v FROM d1_meta WHERE k = 'digest'"); out.last = last ? JSON.parse(last.v) : null;
      return NextResponse.json(out);
    }
    // one more notification to everyone with them on, now ("all" is only ever sent after the admin confirms)
    if (body.all) return NextResponse.json({ push: await dailyPush(undefined, true) });
    if (!only) return NextResponse.json({ error: "Say test, dryRun or all" }, { status: 400 });
    const n = (await d1One<{ n: number }>("SELECT COUNT(*) n FROM push_subs WHERE user_id = ?", [only]))?.n ?? 0;
    return NextResponse.json({ phones: n, push: await dailyPush(only) }); // a test that reaches nobody has to say why
  } catch (e) { console.error("digest", (e as Error).message); return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
