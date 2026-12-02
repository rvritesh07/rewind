// A second copy of every paper PDF: rewind-papers → rewind-papers-backup (another bucket, kept in Western Europe). Runs in
// the 5-minute cron for up to ~25 s, copying what's new or changed (by size); where it got to is kept in d1_meta. After a
// full pass it waits a week before the next. Files deleted from the main bucket stay in the backup, so a mistake can be
// undone. shortcut: a takedown's file stays in the backup too; delete it there by hand if a removal request needs that.
export interface MirrorEnv { DB: D1Database; PAPERS?: R2Bucket; PAPERS_BACKUP?: R2Bucket }
type State = { cursor: string; done: number; copied: number; last?: number };

export async function mirror(env: MirrorEnv) {
  if (!env.PAPERS || !env.PAPERS_BACKUP) return;
  const row = await env.DB.prepare("SELECT v FROM d1_meta WHERE k = 'r2mirror'").first<{ v: string }>();
  let s: State = row ? JSON.parse(row.v) : { cursor: "", done: 0, copied: 0 };
  if (!s.cursor && s.done && Date.now() - s.done < 7 * 86400_000) return;
  const start = Date.now();
  while (Date.now() - start < 25_000) {
    const page = await env.PAPERS.list({ cursor: s.cursor || undefined, limit: 100 });
    for (const o of page.objects) {
      if (Date.now() - start > 25_000) return save(env, s); // out of time: this page is looked at again next run
      const b = await env.PAPERS_BACKUP.head(o.key);
      if (b && b.size === o.size) continue;
      const obj = await env.PAPERS.get(o.key); if (!obj) continue;
      await env.PAPERS_BACKUP.put(o.key, obj.body, { httpMetadata: obj.httpMetadata, customMetadata: obj.customMetadata });
      s.copied++;
    }
    if (!page.truncated) { s = { cursor: "", done: Date.now(), copied: 0, last: s.copied }; break; }
    s.cursor = page.cursor;
  }
  await save(env, s);
}
const save = (env: MirrorEnv, s: State) =>
  env.DB.prepare("INSERT INTO d1_meta (k, v) VALUES ('r2mirror', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(s)).run();
