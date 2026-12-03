// The site check, every 10 minutes from this service's own timer (it used to run on GitHub every 30 minutes, which
// used most of the free GitHub minutes the crawler needs). Opens the main pages and runs the deep check (/api/health:
// database, a sign-in code, a session, a paper's PDF, email). Two failures in a row → a push to Ritesh's phone (ntfy);
// when it passes again, "back up". GitHub's own check (.github/workflows/uptime.yml) stays as a backup every 6 hours.
// The site's workers.dev address: Bot Fight Mode on rewindpyq.com challenges machines, x-site-check lets this through.
const SITE = "https://rewind-site.rkritesh2580.workers.dev";
const NTFY = "https://ntfy.sh/rewind-2cbebe7b0c38";

export async function siteCheck(db: D1Database, key: string) {
  const fails: string[] = [];
  const open = async (path: string, headers: Record<string, string> = {}) => {
    try {
      const r = await fetch(SITE + path, { headers: { "x-site-check": "1", ...headers }, signal: AbortSignal.timeout(30_000) });
      const t = await r.text();
      if (!r.ok || t.length < 10 || t.includes('"ok":false')) fails.push(`${path} answered ${r.status}${path.startsWith("/api/health") ? `: ${t.slice(0, 200)}` : ""}`);
    } catch (e) { fails.push(`${path} didn't answer (${(e as Error).name})`); }
  };
  for (const p of ["/", "/papers?q=physics", "/api/status"]) await open(p);
  await open("/api/health", { "x-sync-key": key });

  await db.prepare("CREATE TABLE IF NOT EXISTS site_check (id INTEGER PRIMARY KEY, fails INTEGER NOT NULL DEFAULT 0, down INTEGER NOT NULL DEFAULT 0, at TEXT)").run();
  const st = (await db.prepare("SELECT fails, down FROM site_check WHERE id = 1").first<{ fails: number; down: number }>()) || { fails: 0, down: 0 };
  const n = fails.length ? st.fails + 1 : 0;
  let down = st.down;
  if (n >= 2 && !st.down) { down = 1; await tell("Rewind looks down", fails.join("\n"), "urgent", "rotating_light"); }
  if (!fails.length && st.down) { down = 0; await tell("Rewind is back up", `Everything passed at ${new Date().toISOString().slice(11, 16)} UTC.`, "default", "white_check_mark"); }
  await db.prepare("INSERT INTO site_check (id, fails, down, at) VALUES (1, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET fails = excluded.fails, down = excluded.down, at = excluded.at")
    .bind(n, down, new Date().toISOString()).run();
}

const tell = (title: string, body: string, priority: string, tags: string) =>
  fetch(NTFY, { method: "POST", headers: { Title: title, Priority: priority, Tags: tags }, body }).catch(() => undefined);
