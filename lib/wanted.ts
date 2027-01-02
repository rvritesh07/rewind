import { unstable_cache } from "next/cache";
import { d1All } from "./d1";

// What students have asked for and we don't have yet (paper_requests, status 'open'), the most-asked first.
// Shown on the upload page so someone about to give a paper can see which one is actually wanted.
//
// D1: one query, kept for half an hour, so a page view costs nothing — 48 reads a day however many students look.
// The table is small (tens of rows) and only the open ones are grouped, so there is no scan worth worrying about;
// LIMIT keeps that true if it ever grows.
export type Wanted = { subject: string; body: string | null; course: string | null; semester: string | null; years: string | null; n: number };

// Requests are typed by hand, so the same paper arrives spelled a dozen ways. Grouping on the trimmed lower-case text
// merges "BA" with "ba  " but not "SKMU" with "Sido Kanhu Murmu University".
// shortcut: no name normalising, so one university can appear as several rows; upgrade when bodies are matched by id.
const SQL = `SELECT subject, body, course, semester, COUNT(*) n, GROUP_CONCAT(DISTINCT year) years
  FROM paper_requests WHERE status = 'open' AND subject IS NOT NULL AND subject <> ''
  GROUP BY lower(trim(subject)), lower(trim(coalesce(body, ''))), lower(trim(coalesce(course, ''))), lower(trim(coalesce(semester, '')))
  ORDER BY n DESC, MAX(created_at) DESC LIMIT ?`;

export const getWanted = (limit = 5) =>
  unstable_cache(async () => await d1All<Wanted>(SQL, [limit]), ["wanted-v1", String(limit)], { revalidate: 1800, tags: ["wanted"] })()
    .catch(() => [] as Wanted[]); // the upload page must still load if this query fails

// "2020, 2023, 2024" → "2020–2024"; a single year stays as it is. Keeps each row to one line.
export function yearSpan(years: string | null): string {
  const n = [...new Set((years || "").split(",").map((y) => parseInt(y.trim(), 10)).filter((y) => y >= 1950 && y <= 2100))].sort((a, b) => a - b);
  if (!n.length) return "";
  return n.length === 1 ? String(n[0]) : `${n[0]}–${n[n.length - 1]}`;
}

/** How many students have already asked for something like this search.
 *
 *  Without it every student who searches and finds nothing believes they are the first to ask, so each one files a
 *  fresh request and every row in the Wanted list reads "1 asked". Telling them others want it too makes them join
 *  the existing request instead, which is what gives those counts any meaning.
 *
 *  D1: the same kept list the upload card uses, asked for with a bigger limit — one query every half hour, however
 *  many students search.
 */
export async function wantedFor(q: string): Promise<number> {
  const t = q.trim().toLowerCase();
  if (t.length < 3) return 0; // "ba" would match half the list
  let n = 0;
  for (const w of await getWanted(80)) {
    const s = (w.subject || "").trim().toLowerCase();
    if ((w.body || "").trim().toLowerCase() === t || s.length > 2 && (s === t || s.includes(t) || t.includes(s))) n += w.n; // "ssc": a whole exam we don't have
  }
  return n;
}
