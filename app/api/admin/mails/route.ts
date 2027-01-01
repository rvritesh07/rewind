import { NextResponse } from "next/server";
import { isAdminRole, who } from "@/lib/whoServer";
import { logStaff } from "@/lib/roles";
import { mailState, saveMails, weekTo, weeklyEmail } from "@/lib/digest";
import { allMails, dated, cleanMail, keep, MAX_MADE, plan, runDay, sendDays } from "@/lib/mailFeed";
import { momentOf } from "@/lib/moments";
import { uuid } from "@/lib/d1";

// Admin → Emails: the feed of marketing emails (lib/mailFeed) in the order they go out, and what can be done with one.
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });

async function feed() {
  const s = await mailState(), days = sendDays(12), next = plan(s, days), day = new Date().toISOString().slice(0, 10);
  // the next six weeks with their dates, then the rest: the ones whose time hasn't come, and the ones already sent
  const q = [...next, ...allMails(s).filter((w) => !w.on && !s.gone.includes(w.id) && !next.includes(w)).sort((a, b) => (s.sent[a.id] || "").localeCompare(s.sent[b.id] || ""))];
  const fresh = (await weekTo()).length, run = s.run && runDay(s, s.run.id, day) === s.run.day ? (await weekTo(s.run.day)).length : fresh; // the one going out now only has the people it missed
  const own = await Promise.all(dated(s, day).map(async (w) => ({ ...w, day: w.on!, last: null, to: (await weekTo(w.on)).length }))); // festivals, each on its own day
  return NextResponse.json({ dated: own, list: q.map((w, i) => ({ ...w, day: i < next.length ? days[i] : "", last: s.sent[w.id] || null, when: w.season ? momentOf(w.season)?.name : undefined, to: w.id === s.run?.id ? run : fresh })), gone: allMails(s).filter((w) => s.gone.includes(w.id)) }, { headers: { "cache-control": "no-store" } });
}
export async function GET(req: Request) { return isAdminRole(await who(req, true)) ? feed() : bad("Admins only.", 403); }

export async function POST(req: Request) {
  const w = await who(req, true); if (!isAdminRole(w)) return bad("Admins only.", 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string; mail?: Record<string, unknown> };
  try {
    const s = await mailState();
    if (b.action === "new") {
      if (s.made.filter((x) => !x.auto).length >= MAX_MADE) return bad(`That's ${MAX_MADE} of your own emails, the most this keeps.`);
      const m = cleanMail(b.mail || {}, `m-${uuid()}`); if (typeof m === "string") return bad(m);
      await saveMails(keep(s, m)); await logStaff(w!.uid, "made email", m.subject, m.id); return feed();
    }
    const m = allMails(s).find((x) => x.id === b.id); if (!m) return bad("That email isn't in the list any more.", 404);
    if (b.action === "edit") { const n = cleanMail(b.mail || {}, m.id, m); if (typeof n === "string") return bad(n); await saveMails(keep(s, n)); await logStaff(w!.uid, "edited email", n.subject, n.id); return feed(); }
    if (b.action === "delete") { await saveMails({ ...s, gone: [...new Set([...s.gone, m.id])], next: s.next === m.id ? undefined : s.next }); await logStaff(w!.uid, "deleted email", m.subject, m.id); return feed(); }
    if (b.action === "restore") { await saveMails({ ...s, gone: s.gone.filter((x) => x !== m.id) }); return feed(); }
    if (b.action === "next" && !m.on) { await saveMails({ ...s, next: m.id }); return feed(); }
    if (b.action === "test") return NextResponse.json(await weeklyEmail({ id: m.id, only: w!.uid }));
    if (b.action === "send") { // only ever sent after the admin confirms
      const r = await weeklyEmail({ id: m.id }); if (r.sent) await logStaff(w!.uid, "emailed everyone", m.subject, m.id); return NextResponse.json(r);
    }
    return bad("Unknown action");
  } catch (e) { console.error("mails", (e as Error).message); return bad((e as Error).message, 500); }
}
