import { ntfy } from "./ntfy";
// Rewind's own daily notification (with the reminders and the two weekly emails): the website sends it (app/api/push/digest),
// this decides when. From 12:00 UTC (5.30pm IST), and a second one from 03:00 UTC (8.30am IST, `morning`) for an email with
// that day's date; each is tried every 5 minutes until it works, at most 6 times a day. Trying again is safe: the
// site skips anyone who already got today's. What happened is kept in d1_meta ('digest'); Admin → Notifications shows
// it, and the third failure is a push to Ritesh's phone, so it can't fail quietly.
type Db = { prepare(sql: string): { first<T>(): Promise<T | null>; bind(v: string): { run(): Promise<unknown> } } }; // the part of D1 this uses
type Reply = { push?: { error?: string; students?: number; reached?: number }; email?: { error?: string } };
export type LastRun = { day: string; at: string; tries: number; ok: boolean; result: string };

export async function daily(db: Db, call: () => Promise<Response>, at = new Date(), tell = ntfy, morning = false) {
  const key = morning ? "occasion" : "digest", from = morning ? 3 : 12;
  if (at.getUTCHours() < from || at.getUTCHours() > from + 2) return;
  const day = at.toISOString().slice(0, 10);
  const row = await db.prepare(`SELECT v FROM d1_meta WHERE k = '${key}'`).first<{ v: string }>();
  const last = row ? (JSON.parse(row.v) as LastRun) : null;
  const tries = last?.day === day ? last.tries : 0;
  if ((last?.day === day && last.ok) || tries >= 6) return;
  const save = (ok: boolean, result: string) => db.prepare(`INSERT INTO d1_meta (k, v) VALUES ('${key}', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v`)
    .bind(JSON.stringify({ day, at: at.toISOString(), tries: tries + 1, ok, result: result.slice(0, 600) } satisfies LastRun)).run();
  await save(false, "started, no answer yet"); // counted before it runs, so a crash can't make it try all evening
  let ok = false, result = "";
  try {
    const r = await call(); const text = await r.text(); result = `${r.status}: ${text}`;
    const j = JSON.parse(text) as Reply;
    ok = r.ok && typeof j.push?.students === "number" && !j.push.error && !j.email?.error && !(j.push.students && !j.push.reached);
  } catch (e) { result = `${result} ${(e as Error).message}`.trim(); }
  await save(ok, result);
  if (!ok && tries + 1 === 3) await tell({ headers: { Title: morning ? "This morning's email is failing" : "Daily notification is failing", Tags: "warning" }, body: result.slice(0, 300) });
}
