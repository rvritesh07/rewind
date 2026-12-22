import { ntfy } from "./ntfy";
// Rewind's own daily notification (and Sunday's email): the website sends it (app/api/push/digest), this decides when.
// From 12:00 UTC (5.30pm IST), tried every 5 minutes until it works, at most 6 times a day. Trying again is safe: the
// site skips anyone who already got today's. What happened is kept in d1_meta ('digest'); Admin → Notifications shows
// it, and the third failure is a push to Ritesh's phone, so it can't fail quietly.
type Db = { prepare(sql: string): { first<T>(): Promise<T | null>; bind(v: string): { run(): Promise<unknown> } } }; // the part of D1 this uses
type Reply = { push?: { error?: string; students?: number; reached?: number }; email?: { error?: string; more?: boolean } };
export type LastRun = { day: string; at: string; tries: number; ok: boolean; result: string };

export async function daily(db: Db, call: () => Promise<Response>, at = new Date(), tell = ntfy) {
  if (at.getUTCHours() < 12 || at.getUTCHours() > 14) return;
  const day = at.toISOString().slice(0, 10);
  const row = await db.prepare("SELECT v FROM d1_meta WHERE k = 'digest'").first<{ v: string }>();
  const last = row ? (JSON.parse(row.v) as LastRun) : null;
  const tries = last?.day === day ? last.tries : 0;
  if ((last?.day === day && last.ok) || tries >= 6) return;
  const save = (ok: boolean, result: string, n = tries + 1) => db.prepare("INSERT INTO d1_meta (k, v) VALUES ('digest', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v")
    .bind(JSON.stringify({ day, at: at.toISOString(), tries: n, ok, result: result.slice(0, 600) } satisfies LastRun)).run();
  await save(false, "started, no answer yet"); // counted before it runs, so a crash can't make it try all evening
  let ok = false, more = false, result = "";
  try {
    const r = await call(); const text = await r.text(); result = `${r.status}: ${text}`;
    const j = JSON.parse(text) as Reply;
    more = !!j.email?.more; // a long list goes out over several runs
    ok = r.ok && !more && typeof j.push?.students === "number" && !j.push.error && !j.email?.error && !(j.push.students && !j.push.reached);
  } catch (e) { result = `${result} ${(e as Error).message}`.trim(); }
  await save(ok, result, more ? tries : undefined); // a part of a long list that went out isn't a failed try
  if (!ok && !more && tries + 1 === 3) await tell({ headers: { Title: "Daily notification is failing", Tags: "warning" }, body: result.slice(0, 300) });
}
