import "server-only";
import { d1Batch, d1Run, withTable } from "./d1";
import { decide, FREE, istDay, type Pass, type PassKind, type Via } from "./passRule";
import { rateHit } from "./limits";

// Who has which paper open (Revi or download), and how: free (counted per day) or by watching an ad. One row per
// student and paper, so asking again is one read by the primary key; today's free count uses the (who, kind, day) index.
const make = () => d1Batch([
  { sql: "CREATE TABLE IF NOT EXISTS passes (who TEXT NOT NULL, kind TEXT NOT NULL, paper_id TEXT NOT NULL, day TEXT NOT NULL, via TEXT NOT NULL, at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (who, kind, paper_id))" },
  { sql: "CREATE INDEX IF NOT EXISTS passes_day ON passes (who, kind, day)" },
]);

/** Opens `paper` for `who` if it is already theirs or a free one is left today (take=false only looks). Fails open. */
export async function usePass(who: string, kind: PassKind, paper: string, take = true): Promise<Pass> {
  const of = FREE[kind], day = istDay();
  try {
    return await withTable(async () => {
      const [own, cnt] = await d1Batch([
        { sql: "SELECT via FROM passes WHERE who = ? AND kind = ? AND paper_id = ?", params: [who, kind, paper] },
        { sql: "SELECT COUNT(*) n FROM passes WHERE who = ? AND kind = ? AND day = ? AND via = 'free'", params: [who, kind, day] },
      ]);
      const d = decide(own[0]?.via as Via | undefined, Number(cnt[0]?.n || 0), of);
      if (d.take && !take) return { ok: false, n: d.n - 1, of };
      if (d.take) await d1Run("INSERT INTO passes (who, kind, paper_id, day, via) VALUES (?, ?, ?, ?, 'free') ON CONFLICT DO NOTHING", [who, kind, paper, day]);
      return { ok: d.ok, via: d.via, n: d.n, of };
    }, make);
  } catch (e) { console.error("pass", (e as Error).message); return { ok: true, n: 0, of }; }
}

/** Is this paper already theirs? (one read; used on every new Revi answer) */
export async function hasPass(who: string, kind: PassKind, paper: string) {
  try {
    return await withTable(async () => !!(await d1Batch([{ sql: "SELECT 1 FROM passes WHERE who = ? AND kind = ? AND paper_id = ?", params: [who, kind, paper] }]))[0].length, make);
  } catch { return true; } // fail open
}

/** After an ad: the paper is theirs. At most 40 a day per student, so a script can't unlock everything. */
export async function grantAd(who: string, kind: PassKind, paper: string): Promise<boolean> {
  if (!(await rateHit([`pass:ad:${who}`], 86400, 40).catch(() => true))) return false;
  await withTable(() => d1Run("INSERT INTO passes (who, kind, paper_id, day, via) VALUES (?, ?, ?, ?, 'ad') ON CONFLICT DO NOTHING", [who, kind, paper, istDay()]), make);
  return true;
}

// Downloads need no account: a visitor is remembered by a random cookie (clearing it only resets the free count).
export const VISITOR = "rw_v";
export function visitorOf(req: Request): { who: string; cookie?: string } {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)rw_v=([a-z0-9-]{20,40})/i);
  if (m) return { who: `v:${m[1]}` };
  const id = crypto.randomUUID();
  return { who: `v:${id}`, cookie: `${VISITOR}=${id}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax` };
}
