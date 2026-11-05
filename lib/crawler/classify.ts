import type { Link, ProgramRow, Rule, Source, SubjectRow, Suggestion } from "./types";

const GENERIC = /^(download|click here|click|here|view|pdf|zip|link|open|file|question paper|qp|answer key|marking scheme|\d+(\.\d+)?\s*(kb|mb))$/i;
export const norm = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[_\-–—.,:;()/\\[\]]+/g, " ").replace(/\s+/g, " ").trim();
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(And|Of|In|The|For|With)\b/g, (m) => m.toLowerCase()) : s);
const bigrams = (s: string) => { const t = ` ${s} `; const out: string[] = []; for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out; };
export function similarity(a: string, b: string) {
  const A = bigrams(norm(a)), B = bigrams(norm(b)); if (!A.length || !B.length) return 0;
  const m = new Map<string, number>(); for (const x of A) m.set(x, (m.get(x) || 0) + 1);
  let hit = 0; for (const x of B) { const n = m.get(x); if (n) { hit++; m.set(x, n - 1); } }
  return (2 * hit) / (A.length + B.length);
}
const fileStem = (url: string, entry = "") => {
  const raw = entry || decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
  return raw.replace(/\.[a-z0-9]+$/i, "").split("/").pop()!;
};
const test = (re: string, s: string) => { try { return new RegExp(re, "i").test(s); } catch { return false; } };

export function pickYear(item: Link, entry: string, minYear: number, maxYear: number): number | null {
  const pools = [decodeURIComponent(new URL(item.url).pathname), item.heading, entry, item.row_text, item.link_text];
  for (const p of pools) {
    for (const m of p.matchAll(/(?<!\d)(19|20)\d{2}(?!\d)/g)) { const y = Number(m[0]); if (y >= minYear && y <= maxYear) return y; }
  }
  return null;
}

// Best human-readable subject name from the link, its row or the file name.
// Third-party link text looks like "CBSE Class 12 Physics 2024 Question Paper PDF (Solved)": keep "Physics".
const NOISE = /\b(cbse|icse|isc|jac|bseb|up\s*board|ssc|cgl|chsl|board|class|std\.?|standard|grade|x{0,1}i{1,3}|xii|x|10th|12th|\d{1,2}(st|nd|rd|th)?|(19|20)\d{2}(-\d{2,4})?|previous|year|years|pyq|question|questions|paper|papers|pdf|download|free|solved|with|solutions?|answers?|official|tier|shift|exam|examination|board\s*exam|set\s*\d+|term\s*[12]|full|latest|new|hindi\s*medium|english\s*medium)\b/gi;
function cleanSubject(raw: string) {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!/\b(question|paper|pdf|previous|pyq|class|board)\b/i.test(s)) return s; // already a plain subject name
  const c = s.replace(/[()\[\]|:,]/g, " ").replace(NOISE, " ").replace(/\s*[-–]\s*/g, " ").replace(/\s+/g, " ").trim();
  return c || s;
}

export function subjectName(item: Link, entry = ""): string | null {
  const cands: string[] = [];
  if (item.link_text && !GENERIC.test(item.link_text.trim())) cands.push(item.link_text);
  if (item.row_text) {
    const first = item.row_text.split(" · ")[0].replace(/\b(download|view|pdf|zip|rar)\b.*$/i, "").replace(/\d+(\.\d+)?\s*(kb|mb|gb)\b/gi, "").trim();
    if (first && !GENERIC.test(first)) cands.push(first);
  }
  const stem = fileStem(item.url, entry).replace(/^[\d\s_\-]+(?=[a-z])/i, "").replace(/(19|20)\d{2}/g, "").replace(/[_\-]+/g, " ").trim();
  if (stem) cands.push(stem);
  for (const c of cands) { const s = cleanSubject(c); if (s.length >= 2 && s.length <= 80 && /[a-z]/i.test(s)) return titleCase(s); }
  return null;
}

export function classify(item: Link, entry: string, src: Source, programs: ProgramRow[], subjects: SubjectRow[], now = new Date().getFullYear()): Suggestion {
  const ctx = `${decodeURIComponent(item.url)} ${item.heading} ${item.row_text} ${item.link_text} ${entry}`;
  // Program: explicit rules → default → name found in the text.
  let program_id: string | null = null;
  for (const r of src.program_rules as Rule[]) if (r.program_id && test(r.match, ctx)) { program_id = r.program_id; break; }
  if (!program_id) program_id = src.default_program_id;
  if (!program_id) { const n = norm(ctx); const hit = programs.filter((p) => n.includes(norm(p.name))).sort((a, b) => b.name.length - a.name.length)[0]; program_id = hit?.id || null; }
  // Variant: rules → default, plus the file name when a ZIP holds several sets.
  let variant = src.default_variant || "Main exam";
  for (const r of src.variant_rules as Rule[]) if (r.variant && test(r.match, ctx)) { variant = r.variant; break; }
  const year = pickYear(item, entry, src.min_year || 1990, now);
  const name = subjectName(item, entry);
  let subject_id: string | null = null; let best = 0;
  if (program_id && name) {
    const n = norm(name);
    for (const s of subjects.filter((x) => x.program_id === program_id)) {
      const score = norm(s.name) === n || (s.code && norm(ctx).includes(norm(s.code))) ? 1 : similarity(s.name, name);
      if (score > best) { best = score; subject_id = s.id; }
    }
    if (best < 0.86) subject_id = null;
  }
  const reasons: string[] = [];
  if (!program_id) reasons.push("class/course not recognised");
  if (!year) reasons.push("year not found");
  if (!subject_id && !(src.auto_create_subjects && name)) reasons.push("subject not recognised");
  return { program_id, subject_id, subject_name: subject_id ? null : name, year, variant, confident: reasons.length === 0, reason: reasons.join(", ") };
}
