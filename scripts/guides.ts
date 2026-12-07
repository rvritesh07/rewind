// Makes Rewind's guides (lib/guides) from Rewind's own data, one a day, as "pending"; Ritesh gets each on his phone with
// Preview / Publish / Skip. Kinds, in turn: the exam season's hub (once per season, first), a subject's questions asked
// again and again (from its question file, scripts/question-index.ts), a university's or board's whole collection.
// The AI only writes the short intro and FAQ from the facts given; every question, number and link comes from the data.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/guides.ts        (PREVIEW=1: one of each kind)
import { d1All, d1Run } from "../lib/d1";
import { GUIDES_TABLE, guideSig, type GuideData, type GuideKind, type GuideLink } from "../lib/guides";
import { realRepeats, type Shard } from "../lib/questions";
import { slug } from "../lib/util";
import { sitePost } from "./siteFiles";

const SITE = (process.env.GUIDE_SITE || "https://rewindpyq.com").replace(/\/$/, ""); // where the links in the notification open
const API = (process.env.AI_API_URL || "https://rewind-data.rkritesh2580.workers.dev").replace(/\/$/, "");
const KEY = (process.env.DATA_SYNC_KEY || "").trim();
const NTFY = /^[\w-]{8,64}$/.test((process.env.NTFY_TOPIC || "").trim()) ? `https://ntfy.sh/${(process.env.NTFY_TOPIC || "").trim()}` : ""; // a secret (NTFY_TOPIC): its pushes carry Skip / Publish links
type Row = Record<string, unknown>;
type Draft = { slug: string; kind: GuideKind; title: string; description: string; subject_id?: string; body_id?: string; data: GuideData; facts: unknown };
const n = (x: number) => x.toLocaleString("en-IN");
const sess = (v: unknown) => (/^main exam$/i.test(String(v)) ? "" : ` · ${v}`);
const list = (q: Record<string, string>) => `/papers?${new URLSearchParams(q)}`;

async function readJSON<T>(path: string): Promise<T | null> {
  const l = await sitePost("/api/storage/presign", { path, get: true });
  const j = (await l.json().catch(() => ({}))) as { url?: string }; if (!j.url) return null;
  const r = await fetch(j.url); return r.ok ? ((await r.json()) as T) : null;
}

// ---- the kinds -------------------------------------------------------------------------------------------------
async function repeated(done: Set<string>): Promise<Draft | null> {
  const manifest = (await readJSON<Record<string, string>>("r2/qindex/manifest.json")) || {};
  const ids = Object.keys(manifest).filter((id) => !done.has(id)).slice(0, 400);
  if (!ids.length) return null;
  const rows: Row[] = [];
  for (let i = 0; i < ids.length; i += 90) rows.push(...await d1All(`SELECT subject_id, subject, program, program_id, body, body_short, body_id, COUNT(*) AS n
    FROM paper_catalog WHERE published AND subject_id IN (${ids.slice(i, i + 90).map(() => "?").join(",")}) GROUP BY subject_id`, ids.slice(i, i + 90)));
  for (const c of rows.filter((r) => Number(r.n) >= 3).sort((a, b) => Number(b.n) - Number(a.n)).slice(0, 15)) {
    const sh = await readJSON<Shard>(`r2/qindex/${c.subject_id}.json`); if (!sh?.rep?.length) continue;
    const groups = realRepeats(sh).map((g) => {
      const papers = [...new Map(g.map((i) => [sh.q[i][0], i])).entries()].sort((a, b) => sh.papers[b[0]][1] - sh.papers[a[0]][1]);
      const years = [...new Set(papers.map(([p]) => sh.papers[p][1]))].sort();
      return { text: sh.q[papers[0][1]][3], years, links: papers.slice(0, 6).map(([p, i]): GuideLink => ({ label: `${sh.papers[p][1]}${sess(sh.papers[p][2])}`, href: `/paper/${sh.papers[p][0]}${sh.q[i][1] ? `#q${sh.q[i][1]}` : ""}` })) };
    }).filter((g) => g.years.length >= 2 && g.text.length > 12).sort((a, b) => b.years.length - a.years.length || b.years[b.years.length - 1] - a.years[a.years.length - 1]).slice(0, 20);
    if (groups.length < 4) continue;
    const years = sh.papers.map((p) => p[1]); const a = Math.min(...years), b = Math.max(...years);
    const name = `${c.subject} (${c.body_short} ${c.program})`;
    return {
      slug: slug(`${c.body_short}-${c.program}-${c.subject}-repeated-questions`).slice(0, 110), kind: "repeated", subject_id: String(c.subject_id), body_id: String(c.body_id),
      title: `${name}: questions asked again and again, ${a}–${b}`,
      description: `${groups.length} questions from ${c.subject} (${c.body_short} ${c.program}) that came back in more than one year's paper, with links to every paper.`,
      data: { intro: "", stats: [{ n: n(sh.papers.length), label: "papers read" }, { n: `${a}–${b}`, label: "years" }, { n: String(groups.length), label: "repeated questions" }],
        repeats: groups, more: { label: `All ${c.subject} papers`, href: list({ body: String(c.body_id), program: String(c.program_id), subject: String(c.subject_id) }) } },
      facts: { subject: c.subject, university: c.body, short: c.body_short, course: c.program, papers: sh.papers.length, years: [a, b], repeated: groups.length, top: groups.slice(0, 5).map((g) => ({ q: g.text.slice(0, 160), years: g.years })) },
    };
  }
  return null;
}

async function university(done: Set<string>): Promise<Draft | null> {
  const bodies = await d1All<Row>(`SELECT body_id, body, body_short, category, COUNT(*) AS n, MIN(year) AS a, MAX(year) AS b FROM paper_catalog WHERE published GROUP BY body_id ORDER BY n DESC LIMIT 80`);
  const c = bodies.find((x) => !done.has(String(x.body_id)) && Number(x.n) >= 20); if (!c) return null;
  const progs = await d1All<Row>(`SELECT program_id, program, COUNT(*) AS n, MIN(year) AS a, MAX(year) AS b, COUNT(DISTINCT subject_id) AS s FROM paper_catalog WHERE published AND body_id = ? GROUP BY program_id ORDER BY n DESC LIMIT 40`, [c.body_id]);
  const recent = await d1All<Row>(`SELECT id, subject, program, year, variant FROM paper_catalog WHERE published AND body_id = ? ORDER BY created_at DESC LIMIT 10`, [c.body_id]);
  const short = String(c.body_short || c.body);
  return {
    slug: slug(`${short}-question-papers-guide`).slice(0, 110), kind: "university", body_id: String(c.body_id),
    title: `${short} previous year question papers: every course, ${c.a}–${c.b}`,
    description: `All ${n(Number(c.n))} ${c.body} papers on Rewind, course by course, from ${c.a} to ${c.b}. Free to read and download.`,
    data: { intro: "", stats: [{ n: n(Number(c.n)), label: "papers" }, { n: String(progs.length), label: progs.length === 1 ? "course" : "courses" }, { n: `${c.a}–${c.b}`, label: "years" }],
      lists: [{ title: "Courses", items: progs.map((p) => ({ label: String(p.program), note: `${n(Number(p.n))} papers · ${p.s} subjects · ${p.a === p.b ? p.a : `${p.a}–${p.b}`}`, href: list({ body: String(c.body_id), program: String(p.program_id) }) })) },
        { title: "Recently added", items: recent.map((r) => ({ label: `${r.subject} ${r.year}`, note: `${r.program}${sess(r.variant)}`, href: `/paper/${r.id}` })) }],
      more: { label: `All ${short} papers`, href: list({ body: String(c.body_id) }) } },
    facts: { name: c.body, short, kind: c.category, papers: c.n, years: [c.a, c.b], courses: progs.slice(0, 12).map((p) => ({ course: p.program, papers: p.n, subjects: p.s })) },
  };
}

// the season that's coming up (India): semester exams in Nov–Dec and Apr–Jun, school boards in Feb–Mar
export function season(now = new Date()) {
  const m = now.getUTCMonth() + 1, y = now.getUTCFullYear();
  if (m >= 9 && m <= 11) return { slug: `december-${y}-semester-exams`, name: `December ${y} semester exams`, cat: "universities" };
  if (m === 12 || m <= 2) return { slug: `board-exams-${m === 12 ? y + 1 : y}`, name: `Board exams ${m === 12 ? y + 1 : y} (Class 10 and 12)`, cat: "school-boards" };
  if (m >= 3 && m <= 5) return { slug: `summer-${y}-semester-exams`, name: `Summer ${y} semester exams`, cat: "universities" };
  return null;
}
async function seasonHub(doneSlugs: Set<string>): Promise<Draft | null> {
  const s = season(); if (!s || doneSlugs.has(s.slug)) return null;
  const bodies = await d1All<Row>(`SELECT body_id, body, body_short, COUNT(*) AS n, MAX(year) AS b FROM paper_catalog WHERE published AND category_id = ? GROUP BY body_id ORDER BY n DESC LIMIT 30`, [s.cat]);
  if (bodies.length < 3) return null;
  const recent = await d1All<Row>(`SELECT id, subject, program, body_short, year, variant FROM paper_catalog WHERE published AND category_id = ? ORDER BY created_at DESC LIMIT 12`, [s.cat]);
  const total = bodies.reduce((a, b) => a + Number(b.n), 0);
  return {
    slug: s.slug, kind: "season", title: `${s.name}: previous year papers to revise from`,
    description: `Previous year papers for the ${s.name.toLowerCase()}: ${n(total)} papers from ${bodies.length} ${s.cat === "school-boards" ? "boards" : "universities"}, free on Rewind.`,
    data: { intro: "", stats: [{ n: n(total), label: "papers" }, { n: String(bodies.length), label: s.cat === "school-boards" ? "boards" : "universities" }],
      lists: [{ title: s.cat === "school-boards" ? "Boards" : "Universities", items: bodies.map((b) => ({ label: String(b.body), note: `${n(Number(b.n))} papers · up to ${b.b}`, href: list({ body: String(b.body_id) }) })) },
        { title: "Just added", items: recent.map((r) => ({ label: `${r.subject} ${r.year}`, note: `${r.body_short} · ${r.program}${sess(r.variant)}`, href: `/paper/${r.id}` })) }],
      more: { label: "Search all papers", href: "/papers" } },
    facts: { season: s.name, papers: total, top: bodies.slice(0, 10).map((b) => ({ name: b.body, papers: b.n })) },
  };
}

// ---- the words: a short intro and three FAQ answers, from the facts only ---------------------------------------
const WRITE = `You write for Rewind (rewindpyq.com), a free site of previous year question papers for Indian students. From the FACTS
only, write a JSON object: {"intro": "2-3 sentences, plain and useful, who this helps and what's on the page", "faq": [{"q": "...", "a": "..."}, x3]}.
FAQ: questions students really search for this topic (where to find the papers, which years, how to use repeated questions to
revise), answered in 1-2 sentences from the FACTS. Never invent numbers, dates, syllabus or exam rules. No hype, no emojis.`;
async function words(d: Draft) {
  try {
    const r = await fetch(`${API}/ai/read`, { method: "POST", headers: { "content-type": "application/json", "x-sync-key": KEY }, body: JSON.stringify({ prompt: `${WRITE}\n\nTITLE: ${d.title}\nFACTS: ${JSON.stringify(d.facts)}`, max_tokens: 900 }) });
    const t = String(((await r.json()) as { text?: string }).text || ""); const o = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)) as GuideData;
    if (typeof o.intro === "string" && o.intro.length > 40) { d.data.intro = o.intro.slice(0, 600); d.data.faq = (o.faq || []).filter((f) => f?.q && f?.a).slice(0, 4); return; }
  } catch (e) { console.log(`words: ${(e as Error).message}`); }
  d.data.intro = d.description; // the facts alone still make a useful page
}

async function save(d: Draft) {
  await words(d);
  await d1Run("INSERT INTO guides (slug, kind, title, description, subject_id, body_id, data) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (slug) DO NOTHING",
    [d.slug, d.kind, d.title.slice(0, 200), d.description.slice(0, 300), d.subject_id || null, d.body_id || null, JSON.stringify(d.data)]);
  const go = (act: "publish" | "skip") => `${SITE}/api/guides?slug=${d.slug}&act=${act}&s=${guideSig(d.slug, act)}`;
  if (NTFY) await fetch(NTFY, { method: "POST", headers: { Title: "New guide to check", Tags: "memo", Click: `${SITE}/guides/${d.slug}?k=${guideSig(d.slug, "view")}`,
    Actions: `view, Preview, ${SITE}/guides/${d.slug}?k=${guideSig(d.slug, "view")}; view, Publish, ${go("publish")}; view, Skip, ${go("skip")}` }, body: d.title }).catch(() => undefined);
  console.log(`made (pending): ${d.title}`); // the preview link only goes to the phone (the job logs are public)
}

async function main() {
  if (!KEY) throw new Error("DATA_SYNC_KEY is not set");
  await d1Run(GUIDES_TABLE);
  const had = await d1All<{ slug: string; subject_id: string | null; body_id: string | null; kind: string }>("SELECT slug, subject_id, body_id, kind FROM guides");
  const slugs = new Set(had.map((g) => g.slug));
  const subjects = new Set(had.filter((g) => g.kind === "repeated").map((g) => String(g.subject_id)));
  const bodies = new Set(had.filter((g) => g.kind === "university").map((g) => String(g.body_id)));
  if (process.env.LIST) { // just say what's there (with Ritesh's preview links)
    for (const g of await d1All<{ slug: string; title: string; status: string; data: string }>("SELECT slug, title, status, data FROM guides ORDER BY created_at DESC LIMIT 20"))
      console.log(`${g.status}: ${g.title}\n  ${SITE}/guides/${g.slug}\n  intro: ${String(JSON.parse(g.data).intro).slice(0, 300)}`);
    return;
  }
  const pending = had.length - (await d1All("SELECT slug FROM guides WHERE status <> 'pending'")).length;
  if (!process.env.PREVIEW && pending >= 5) { console.log(`${pending} guides are waiting for a check: none made today`); return; }
  const kinds: (() => Promise<Draft | null>)[] = process.env.PREVIEW ? [() => seasonHub(slugs), () => repeated(subjects), () => university(bodies)]
    : [() => seasonHub(slugs), new Date().getUTCDate() % 2 ? () => repeated(subjects) : () => university(bodies), () => repeated(subjects), () => university(bodies)];
  for (const make of kinds) {
    const d = await make().catch((e) => { console.log(`skipped a kind: ${(e as Error).message}`); return null; });
    if (!d || slugs.has(d.slug)) continue;
    await save(d); slugs.add(d.slug);
    if (!process.env.PREVIEW) break; // one a day
  }
}
if (process.argv[1]?.endsWith("guides.ts")) main().catch((e) => { console.error(e); process.exit(1); }); // not when imported (tests)
