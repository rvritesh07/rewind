// Puts every university's courses back to one entry each (lib/courses says which names are the same course):
//   1. the same course written twice ("BA", "Bachelor of Arts (B.A.)") → the one with most papers keeps all subjects;
//   2. names that are no course at SKMU ("PYQs", "Sem-V", "Core-III", "Hist") → each paper goes to its real course, read
//      from its file's name or its own header;
//   3. courses left empty, that no source files into → switched off.
// Nothing is deleted: a course or subject is switched off; a second copy of a paper is unpublished and its address forwards
// to the one kept (lib/mergePaper). Every move is printed. --apply makes the changes; without it, only the report.
//   DATA_SYNC_KEY=… node --conditions=react-server --import tsx scripts/merge-courses.ts [--apply]
import { coreClient } from "../lib/coreDb";
import { d1All } from "../lib/d1";
import { courseKey, isCourse } from "../lib/courses";
import { mergePaper } from "../lib/mergePaper";
import { cleanSubjectName, subjectKey } from "../lib/subjectName";

type Prog = { id: string; body_id: string; name: string; active: number; n: number };
type Paper = { id: string; subject_id: string; program_id: string; subject: string; year: number; variant: string; language: string; label: string | null; course: string | null; code: string | null; said: string | null };

const ROMAN: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10", xi: "11", xii: "12", xiii: "13", xiv: "14" };
const num = (x: string) => ROMAN[x.toLowerCase()] || String(Number(x) || x);
// SKMU's old (CBCS) paper numbers: 502 is Core-12, 503 is DSE-1 …
const CBCS: Record<string, string> = { "101": "CORE-1", "102": "CORE-2", "201": "CORE-3", "202": "CORE-4", "301": "CORE-5", "302": "CORE-6", "303": "CORE-7", "401": "CORE-8", "402": "CORE-9", "403": "CORE-10", "501": "CORE-11", "502": "CORE-12", "503": "DSE-1", "504": "DSE-2" };
const COMMERCE = /^(com|commerce)\b/i, ARTS = /^(history|economics|english|geography|political|hindi|sociology|philosophy|psychology|maithili|value)/i, SCIENCE = /^(physics|chemistry|zoology|botany|mathematics|geology|statistics)/i;
const BCA: [RegExp, string][] = [[/c\+\+/i, "Programming Fundamentals Using C++"], [/data ?base/i, "Database Management System"], [/micro ?processor/i, "Microprocessor"], [/software/i, "Software Engineering"], [/java/i, "Programming in Java"], [/computation/i, "Theory of Computation"], [/^math/i, "Mathematics"], [/network prog/i, "Network Programming"], [/system arch/i, "Computer System Architecture"]];

// "Hindi (AEC-I, Group B)" and "Hindi (AEC-1, Group B)" are one subject
const key = (name: string) => subjectKey(name.replace(/-([IVX]+)\b/g, (_m, r: string) => `-${num(r)}`));

/** Where a paper filed under a non-course at SKMU belongs. label: its file's name ("2023 KK (Sem-5)- History (502) Code-24 (b) Core-XII"). */
export function skmuPlace(p: { subject: string; year: number; variant: string; label?: string | null; course?: string | null; code?: string | null; said?: string | null }): { course: string; subject: string; variant: string } | null {
  const file = (p.label || "").split("/").pop()!.replace(/\.pdf$/i, "");
  const label = /^20\d\d\b.*sem/i.test(file) ? file : /^20\d\d\b.*sem/i.test(p.subject) ? p.subject : "";
  const all = label || [p.subject, p.said, p.code, p.course].filter(Boolean).join(" ");
  const sem = /semester (\d)/i.exec(p.variant)?.[1] || /sem[\s-]*([ivx]+|\d)/i.exec(label)?.[1];
  const t = /\b(core|dse|mj|mn|mdc|ge|sec|sfc|aec|vac)(?![a-z])\s*[-–]?\s*(\d{1,2}\b|[ivx]+\b)?/i.exec(all), n = /\(?\b([1-5]0[1-4])\b/.exec(all)?.[1];
  const type = t?.[1].toUpperCase().replace("SFC", "SEC"), nep = !!type && /^(MJ|MN|MDC|AEC|VAC|SEC)$/.test(type) && !/\bKK\b/i.test(all) || /spoken english/i.test(all), group = /\bgr\.?\s*([a-c])\b(?!\s*&)/i.exec(all)?.[1].toUpperCase();
  const code = (t && t[2] ? `${type}-${num(t[2])}` : type === "GE" ? "GE" : n ? CBCS[n] || "" : "") + (nep && t?.[2] && group ? `, Group ${group}` : ""); // each group sits a paper of its own
  let name = label ? label.replace(/^20\d\d\s*/, "").replace(/^.*?sem[\s-]*([ivx]+|\d)\)?\s*/i, "") : p.subject;
  name = name.replace(/\bcode\s*[-–]?\s*\d+\s*(\(\s*\w\s*\(?\)?)?/gi, " ").replace(/\b(core|dse|mj|mn|mdc|ge|sec|sfc|aec|vac)\s*[-–]?\s*(\d+|[ivx]+)?\b/gi, " ").replace(/\bgr\.?\s*[a-c](\s*&\s*[a-c])?\b/gi, " ")
    .replace(/\(?\b\d{3}\b\)?/g, " ").replace(/\([^)]*\)?|[()=:]/g, " ").replace(/^(kk|ug|ss)\b/i, " ").replace(/\s+/g, " ").replace(/^[\s\-–—.]+|[\s\-–—.]+$/g, "").trim();
  if (label && /^(geol|psy)$/i.test(p.subject)) name = p.subject; // two files are misnamed; their own header is right
  if (!label && /^geol/i.test(p.said || "")) name = "Geology"; if (/^[A-Z]{2}[a-z]{3}/.test(name)) name = name[0] + name.slice(1).toLowerCase();
  if (/^z$/i.test(name)) name = "Zoology"; if (/^(p\.? ?sc|p\.? science|pol science)\.?$/i.test(name)) name = "Political Science"; if (/^geol\.?$/i.test(name)) name = "Geology"; if (/^(gcog)$/i.test(name)) name = "Geography";
  if (/^hin$/i.test(name)) name = "Hindi"; if (/^stat$/i.test(name)) name = "Statistics"; if (/^mgt$/i.test(name)) name = "Management"; if (/^(evs|environmental)/i.test(name)) name = "Environmental Studies"; if (/^dig/i.test(name)) name = "Digital Education";
  if (COMMERCE.test(name)) name = "Commerce"; name = name === name.toUpperCase() && name.length > 4 ? name.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : name; name = cleanSubjectName(name) || name;
  if (/^ml$/i.test(name)) name = "Maithili"; else if (/^M Edu/.test(p.course || "")) name = "Value and Moral Education"; else if (!name || name.length < 3) return null;
  const core = Number(/^CORE-(\d+)$/.exec(code)?.[1]) || 0; // which semester each core paper is in, whatever the file's name says
  const variant = core ? `Semester ${[2, 4, 7, 10, 12, 14].findIndex((n) => core <= n) + 1}` : sem ? `Semester ${num(sem)}` : p.variant;
  if (/\bBCA\b/i.test(label)) return { course: "BCA", subject: BCA.find(([re]) => re.test(name))?.[1] || name, variant };
  if (/\bBBA\b/i.test(label)) return { course: "BBA", subject: name.replace(/bussiness/i, "Business"), variant };
  const withCode = code ? `${name} (${code})` : name;
  if (nep || (!/\b(KK|SS)\b/.test(all) && !code && p.year >= 2023 && num(sem || "") === "1") || (/\bUG\b/.test(all) && p.year >= 2023)) return { course: "UG (FYUGP)", subject: withCode, variant };
  const course = COMMERCE.test(name) ? "B.Com." : ARTS.test(name) ? "B.A." : SCIENCE.test(name) ? "B.Sc." : "";
  return course ? { course, subject: withCode, variant } : null;
}

async function main() {
  const APPLY = process.argv.includes("--apply"), sb = coreClient(null); const say = (s: string) => console.log(s);
  const ok = <T extends { error: { message: string } | null }>(r: T) => { if (r.error) throw new Error(r.error.message); return r; };
  const bodies = await d1All<{ id: string; name: string }>("SELECT id, name FROM bodies WHERE category_id = 'universities' AND id IN (SELECT body_id FROM programs) ORDER BY name");
  const sources = await d1All<{ id: string; name: string; default_program_id: string | null; program_rules: string | null; subject_rules: string | null }>("SELECT id, name, default_program_id, program_rules, subject_rules FROM crawl_sources");
  const used = (id: string) => sources.some((s) => s.default_program_id === id || (s.program_rules || "").includes(id) || (s.subject_rules || "").includes(id));
  let moved = 0, copies = 0, off = 0, left = 0;

  for (const b of bodies) {
    const progs = await d1All<Prog>("SELECT p.id, p.body_id, p.name, p.active, (SELECT count(*) FROM subjects s JOIN papers x ON x.subject_id = s.id WHERE s.program_id = p.id AND x.published) AS n FROM programs p WHERE p.body_id = ?", [b.id]);
    const subs = await d1All<{ id: string; program_id: string; name: string; active: number }>("SELECT s.id, s.program_id, s.name, s.active FROM subjects s JOIN programs p ON p.id = s.program_id WHERE p.body_id = ?", [b.id]);
    const skmu = /^Sido Kanhu/.test(b.name); const plan: { paper: Paper; to: Prog; subject: string; variant: string }[] = []; const emptied = new Set<string>();
    // names inside SKMU's ZIP, read by the queue's own index (looked up per paper, each one read the whole queue)
    const labels = new Map(skmu ? (await Promise.all(sources.filter((s) => s.name === "Admin uploads · SKMU").map((s) => d1All<{ paper_id: string; entry: string }>("SELECT paper_id, entry FROM crawl_items WHERE source_id = ? AND status = 'published'", [s.id])))).flat().map((r) => [r.paper_id, r.entry]) : []);
    const papersOf = async (id: string) => (await d1All<Omit<Paper, "label">>(`SELECT x.id, x.subject_id, s.program_id, s.name AS subject, x.year, x.variant, x.language, json_extract(x.content, '$.meta.course') AS course, json_extract(x.content, '$.meta.paperCode') AS code, json_extract(x.content, '$.meta.subject') AS said FROM papers x JOIN subjects s ON s.id = x.subject_id WHERE s.program_id = ? AND x.published`, [id])).map((x): Paper => ({ ...x, label: labels.get(x.id) || null }));
    // 1. the same course written more than once
    const groups = new Map<string, Prog[]>(); for (const p of progs) if (isCourse(p.name) && !(skmu && p.name === "UG")) { const k = courseKey(p.name); groups.set(k, [...(groups.get(k) || []), p]); }
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const [to, ...rest] = [...g].sort((x, y) => Number(used(y.id)) - Number(used(x.id)) || y.active - x.active || Number(/[a-z]/.test(y.name)) - Number(/[a-z]/.test(x.name)) || y.n - x.n || x.name.length - y.name.length);
      if (!to.active) continue;
      for (const p of rest) {
        if (p.active || p.n) say(`${b.name}: "${p.name}" (${p.n}) → "${to.name}" (${to.n})`);
        if (p.n) for (const x of await papersOf(p.id)) plan.push({ paper: x, to, subject: x.subject, variant: x.variant });
        emptied.add(p.id);
        for (const s of sources.filter((x) => x.default_program_id === p.id || (x.program_rules || "").includes(p.id) || (x.subject_rules || "").includes(p.id))) {
          say(`   source "${s.name}" now files into "${to.name}"`);
          const swap = (t: string | null) => JSON.parse((t || "[]").replaceAll(p.id, to.id)) as unknown;
          if (APPLY) ok(await sb.from("crawl_sources").update({ ...(s.default_program_id === p.id ? { default_program_id: to.id } : {}), program_rules: swap(s.program_rules), subject_rules: swap(s.subject_rules) }).eq("id", s.id));
        }
      }
    }
    // 2. SKMU's names that are no course
    if (skmu) for (const p of progs.filter((x) => x.n && (!isCourse(x.name) || x.name === "UG"))) for (const x of await papersOf(p.id)) {
      const at = skmuPlace(x); let to = at && progs.find((y) => y.name === at.course);
      if (at && !to) { say(`${b.name}: new course ${at.course}`); to = { id: "", body_id: b.id, name: at.course, active: 1, n: 0 };
        if (APPLY) to.id = (ok(await sb.from("programs").upsert({ body_id: b.id, name: at.course, level: "ug" }, { onConflict: "body_id,name" }).select("id").single()).data as { id: string }).id; progs.push(to); }
      if (!at || !to) { left++; say(`   LEFT "${p.name}" · ${x.subject} · ${x.year} · ${x.variant} · ${x.label || x.course || ""} (/paper/${x.id})`); continue; }
      plan.push({ paper: x, to, subject: at.subject, variant: at.variant }); emptied.add(p.id);
    }
    // the moves
    const taken = new Map<string, string>(); for (const t of new Set(plan.map((x) => x.to))) if (t.id) for (const x of await papersOf(t.id)) taken.set(`${t.name}|${key(x.subject)}|${x.year}|${x.variant}|${x.language}`, x.id);
    for (const m of plan) {
      const k = (v: string) => `${m.to.name}|${key(m.subject)}|${m.paper.year}|${v}|${m.paper.language}`, was = progs.find((x) => x.id === m.paper.program_id)!.name;
      let variant = m.variant; const twin = taken.get(k(variant));
      // the same numbered paper of the same exam (or the same BCA subject) is the same paper; anything else is kept beside it
      if (twin && skmu && (/\((CORE|DSE|MJ|MN|MDC|GE|SEC|AEC|VAC)-\d+(, Group [A-C])?\)$/.test(m.subject) || m.to.name === "BCA")) {
        copies++; say(`   copy: "${was}" · ${m.paper.subject} · ${m.paper.year} (/paper/${m.paper.id}) = /paper/${twin}`);
        if (APPLY) await mergePaper(twin, m.paper.id, null, "same course, paper number and exam"); continue;
      }
      for (let i = 2; taken.has(k(variant)); i++) variant = `${m.variant} · Paper ${i}`;
      taken.set(k(variant), m.paper.id); moved++; say(`   ${was} · ${m.paper.subject} · ${m.paper.year} · ${m.paper.variant} → ${m.to.name} · ${m.subject} · ${variant}`);
      if (!APPLY) continue;
      let sid = subs.find((s) => s.program_id === m.to.id && key(s.name) === key(m.subject))?.id;
      if (!sid) { sid = (ok(await sb.from("subjects").upsert({ program_id: m.to.id, name: m.subject, active: true }, { onConflict: "program_id,name" }).select("id").single()).data as { id: string }).id; subs.push({ id: sid, program_id: m.to.id, name: m.subject, active: 1 }); }
      // a hidden paper (an earlier second copy) may hold this place: it steps aside, still hidden
      const held = (await d1All<{ id: string; published: number }>("SELECT id, published FROM papers WHERE subject_id = ? AND year = ? AND variant = ? AND language = ? AND id <> ?", [sid, m.paper.year, variant, m.paper.language, m.paper.id]))[0];
      if (held && !held.published) ok(await sb.from("papers").update({ variant: `${variant} · hidden ${held.id.slice(0, 4)}` }).eq("id", held.id));
      ok(await sb.from("papers").update({ subject_id: sid, variant }).eq("id", m.paper.id));
    }
    // 3. what is empty now (and nothing files into) is switched off
    const gone = progs.filter((p) => p.active && (emptied.has(p.id) || (!p.n && !used(p.id))) && !plan.some((m) => m.to === p) && !(skmu && left && !isCourse(p.name) && p.n && !emptied.has(p.id)));
    if (gone.length) say(`${b.name}: switched off ${gone.length} empty: ${gone.map((p) => p.name).join(" | ")}`); off += gone.length;
    if (APPLY) for (const p of gone) ok(await sb.from("programs").update({ active: false }).eq("id", p.id));
  }
  say(`${APPLY ? "DONE" : "REPORT ONLY"}: ${moved} papers moved, ${copies} second copies joined, ${off} courses switched off, ${left} left for a person`);
}
if (process.argv[1]?.endsWith("merge-courses.ts")) main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
