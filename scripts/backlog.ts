// How much is still waiting in the crawl queue, pushed to Ritesh's phone (.github/workflows/backlog.yml, weekly).
// It runs here, in GitHub Actions, because this is where the keys are: a chat session can reach neither D1 nor the
// GitHub API, so the check that used to be a scheduled chat task could never actually read the numbers.
//
// One grouped count over crawl_items, which the status index covers, so it is cheap to run once a week.
import { d1All } from "../lib/d1";

const NTFY = /^[\w-]{8,64}$/.test((process.env.NTFY_TOPIC || "").trim()) ? `https://ntfy.sh/${(process.env.NTFY_TOPIC || "").trim()}` : "";

async function main() {
  const rows = await d1All<{ status: string; n: number }>("SELECT status, COUNT(*) n FROM crawl_items GROUP BY status ORDER BY n DESC");
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n]));
  const waiting = (by.new || 0) + (by.queued || 0);
  const line = rows.map((r) => `${r.status} ${r.n.toLocaleString("en-IN")}`).join(" · ");
  console.log(line);
  console.log(`waiting: ${waiting}`);

  // The crawl runs three times a day while there is a backlog. Once it is nearly clear, once a day is enough —
  // every extra run costs Actions minutes and D1 reads for nothing.
  const advice = waiting < 500
    ? "Backlog is clear. Worth putting crawl.yml back to once a day (\"20 8 * * *\") and thumbs.yml to \"15 10 * * *\"."
    : `Still ${waiting.toLocaleString("en-IN")} waiting — leave the crawl at three times a day.`;
  console.log(advice);
  if (NTFY) await fetch(NTFY, { method: "POST", headers: { Title: "Rewind crawl backlog", Tags: "hourglass" }, body: `${line}\n\n${advice}` });
}

main().catch((e) => { console.error(e.message); process.exit(1); });
