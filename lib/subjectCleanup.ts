import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseSubjectName, withSet } from "./subjectName";

// One-off (and repeatable) tidy-up of school-board subjects: every subject whose name is really a file name ("3-2(Mathematics
// Standard)", "Maths Basic", "HINDI (Elective)") is folded into the properly named subject of the same class; the set it
// carried moves into each paper's session label ("Main exam · Set 30/3/2"). A paper is moved only if the target subject
// has no paper with the same year, session and language already — those are listed for a person to look at, never
// deleted. Subjects left without papers are switched off (kept, not deleted).
type Sub = { id: string; program_id: string; name: string; code: string | null; active: boolean };
type Pap = { id: string; subject_id: string; year: number; variant: string; language: string };
const norm = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9ऀ-ॿ]+/g, " ").trim();

async function all<T>(q: (from: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) { const { data, error } = await q(from); if (error) throw new Error(error.message); out.push(...((data || []) as T[])); if (!data || data.length < 1000) break; }
  return out;
}

export async function cleanSubjects(sb: SupabaseClient, o: { apply?: boolean; category?: string } = {}) {
  const cat = o.category || "school-boards";
  const bodies = await all<{ id: string }>((f) => sb.from("bodies").select("id").eq("category_id", cat).range(f, f + 999));
  const progs = await all<{ id: string; name: string }>((f) => sb.from("programs").select("id,name").in("body_id", bodies.map((b) => b.id)).range(f, f + 999));
  const pname = new Map(progs.map((p) => [p.id, p.name]));
  const subs = await all<Sub>((f) => sb.from("subjects").select("id,program_id,name,code,active").in("program_id", progs.map((p) => p.id)).order("id").range(f, f + 999));
  const papers: Pap[] = [];
  for (let i = 0; i < subs.length; i += 150) papers.push(...await all<Pap>((f) => sb.from("papers").select("id,subject_id,year,variant,language").in("subject_id", subs.slice(i, i + 150).map((s) => s.id)).order("id").range(f, f + 999)));
  const bySub = new Map<string, Pap[]>(); for (const p of papers) (bySub.get(p.subject_id) || bySub.set(p.subject_id, []).get(p.subject_id)!).push(p);

  const groups = new Map<string, { subs: Sub[]; clean: string }>();
  for (const s of subs) {
    const c = parseSubjectName(s.name); if (!c.name) continue; const k = `${s.program_id}|${norm(c.name)}`;
    const g = groups.get(k) || { subs: [], clean: c.name }; g.subs.push(s);
    if (s.name === c.name) g.clean = c.name; // a subject already named properly decides the spelling
    groups.set(k, g);
  }

  const renames: string[] = []; const moves: Array<{ from: string; to: string; cls: string; n: number }> = []; const conflicts: string[] = []; const off: string[] = [];
  const plan: Array<{ paper: string; subject: string; variant: string }> = []; const renameOps: Array<{ id: string; name: string; code?: string }> = []; const offOps: string[] = [];
  for (const g of groups.values()) {
    const exact = g.subs.find((s) => s.name === g.clean);
    const canon = exact || [...g.subs].sort((a, b) => (bySub.get(b.id)?.length || 0) - (bySub.get(a.id)?.length || 0))[0];
    const cls = pname.get(canon.program_id) || "";
    if (canon.name !== g.clean) { renames.push(`${cls}: "${canon.name}" → "${g.clean}"`); renameOps.push({ id: canon.id, name: g.clean }); }
    // what the canonical subject already holds (after its own set is added to its labels)
    const taken = new Set<string>();
    const own = parseSubjectName(canon.name).set;
    for (const p of bySub.get(canon.id) || []) { const v = withSet(p.variant, own); taken.add(`${p.year}|${v}|${p.language}`); if (v !== p.variant) plan.push({ paper: p.id, subject: canon.id, variant: v }); }
    for (const s of g.subs) {
      if (s.id === canon.id) continue;
      const set = parseSubjectName(s.name).set; let n = 0;
      for (const p of bySub.get(s.id) || []) {
        const v = withSet(p.variant, set); const k = `${p.year}|${v}|${p.language}`;
        if (taken.has(k)) { conflicts.push(`${cls} ${g.clean} ${p.year} "${v}" (${p.language}) — "${s.name}" has the same paper slot as one already under "${g.clean}"`); continue; }
        taken.add(k); plan.push({ paper: p.id, subject: canon.id, variant: v }); n++;
      }
      if (n) moves.push({ from: s.name, to: g.clean, cls, n });
      const left = (bySub.get(s.id)?.length || 0) - n;
      if (!left && s.active) { off.push(`${cls}: "${s.name}"`); offOps.push(s.id); }
    }
  }
  if (o.apply) {
    // free the clean names first (a subject being switched off may hold one), then rename, then move papers
    for (const r of renameOps) { const { error } = await sb.from("subjects").update({ name: r.name }).eq("id", r.id); if (error) conflicts.push(`rename failed "${r.name}": ${error.message}`); }
    for (const p of plan) { const { error } = await sb.from("papers").update({ subject_id: p.subject, variant: p.variant }).eq("id", p.paper); if (error) conflicts.push(`paper ${p.paper}: ${error.message}`); }
    for (let i = 0; i < offOps.length; i += 100) await sb.from("subjects").update({ active: false }).in("id", offOps.slice(i, i + 100));
  }
  return { applied: !!o.apply, subjects: subs.length, papers: papers.length, renames, moves, movedPapers: plan.length, conflicts, switchedOff: off.length, switchedOffList: off.slice(0, 40) };
}
