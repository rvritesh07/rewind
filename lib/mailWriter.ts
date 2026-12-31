import "server-only";
import { syncKey } from "@/lib/d1";
import { dataFetch } from "@/lib/dataFetch";
import { ART, type ArtName } from "@/lib/emailArt";
import { allMails, artOf, fresh, keep, lately, plan, sendDays, type MailState } from "@/lib/mailFeed";
import { JUDGE, passing, WRITER, type Draft } from "@/lib/mailRule";
import { FESTIVALS, festivalOn, SEASONS, seasonsOn, type Moment } from "@/lib/moments";
import { doodle, type Weekly } from "@/lib/voice";

// New marketing emails, so the feed never runs dry and nobody has to write them: once a day, if one of the next four send
// days would get an old email again (or a festival is close and has none), Rewind writes one for it. What goes in: the
// drawing, what's going on that week (lib/moments) and every joke already told. What comes out is checked by rule and then
// by a second, stricter read (lib/mailRule); if none is good enough, it tries again tomorrow, up to two weeks ahead of the
// day. It then waits in Admin → Emails like any other, to edit or delete. About a rupee per email at most.
const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
async function ask(system: string, user: string, temperature: number): Promise<Record<string, unknown>> {
  const r = await dataFetch(`${API}/ai/write`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(120_000), headers: { "content-type": "application/json", "x-sync-key": await syncKey() }, body: JSON.stringify({ system, user, temperature }) });
  const j = (await r.json().catch(() => ({}))) as { data?: Record<string, unknown>; error?: string }; if (!r.ok || !j.data) throw new Error(`writer: ${j.error || r.status}`); return j.data;
}

const taken = new Set([...FESTIVALS, ...SEASONS].flatMap((m) => m.art)), says = (a: string) => (ART as Record<string, { say?: string }>)[a]?.say;
const FREE = (Object.keys(ART) as ArtName[]).filter((a) => says(a) && !taken.has(a) && a !== "w-party");
/** What needs writing next: the day, what it's about, and the drawing for it (the one that rested longest). */
export function nextJob(s: MailState, at = new Date()): { day: string; moment?: Moment; art: ArtName } | null {
  const days = sendDays(4, at), p = plan(s, days);
  const i = days.findIndex((d, k) => { const f = festivalOn(d); return !p[k] || !fresh(s, p[k], d) || (!!f && ![...p.slice(0, k + 1), ...lately(s, 2)].some((w) => w.season === f.id)); });
  if (i < 0) return null;
  const used = lately(s, 400).map(artOf), rest = (a: string) => (p.some((w) => artOf(w) === a) ? -1 : used.includes(a) ? used.indexOf(a) : 999); // how many emails ago; in the plan already = never
  const best = (xs: string[]) => [...xs].sort((a, b) => rest(b) - rest(a))[0] as ArtName;
  const day = days[i], fest = festivalOn(day), before = i ? p[i - 1] : lately(s, 1)[0];
  if (fest && !p.slice(0, i).some((w) => w.season === fest.id)) return { day, moment: fest, art: best(fest.art) };
  const season = SEASONS.some((m) => m.id === before?.season) ? undefined : seasonsOn(day).find((m) => rest(best(m.art)) > 11);
  return season ? { day, moment: season, art: best(season.art) } : { day, art: best(FREE) };
}

/** Writes the next email if one is needed. Returns what it did, for the run's log. */
export async function writeAhead(load: () => Promise<MailState>, save: (s: MailState) => Promise<unknown>, tell: (m: { title: string; body: string; url: string }) => Promise<unknown>): Promise<string | undefined> {
  const s = await load(), job = nextJob(s); if (!job) return;
  const told = allMails(s).flatMap((w) => [w.subject, w.poster?.head || ""]).filter(Boolean);
  const about = `Drawing: ${says(job.art)}\nWhat's going on: ${job.moment?.what || "nothing special, any time of the year"}.`;
  const list = passing((await ask(WRITER, `${about}\nJokes already told, never repeat one: ${told.slice(0, 90).join(" / ").replace(/\n/g, " ")}`, 0.9)).list, told);
  if (!list.length) return `${job.day}: nothing usable`;
  const best = Number((await ask(JUDGE, `${about}\n\n${list.map((d, k) => `${k + 1}. ${JSON.stringify(d)}`).join("\n")}`, 0.2)).best) || 0, d: Draft | undefined = list[best - 1];
  if (!d) return `${job.day}: none good enough`;
  const m: Weekly = { id: `a-${job.day}-${Math.random().toString(36).slice(2, 6)}`, auto: true, made: true, ...(job.moment ? { season: job.moment.id } : {}), subject: d.subject, preheader: d.preheader, lines: [d.line], cta: d.cta, path: "/papers", poster: doodle(job.art, d.head) };
  const now = await load(), old = new Date(Date.now() - 400 * 86400_000).toISOString().slice(0, 10); // read again: the admin may have changed something meanwhile
  await save(keep({ ...now, made: now.made.filter((x) => !(x.auto && now.sent[x.id] && now.sent[x.id] < old)) }, m));
  await tell({ title: "Rewind wrote a new email", body: `${d.subject}\nFor ${job.day}. Look at it, change it or delete it in Admin.`, url: "https://rewindpyq.com/admin?tab=emails" });
  return `${job.day}: ${d.subject}`;
}
