import { slug } from "./util";
import type { Facet } from "./types";

// Readable addresses for the paper lists: /pyq/skmu, /pyq/skmu/bca, /pyq/skmu/bca/software-engineering — the words
// students search for, instead of /papers?body=<id>&program=<id>. Built from the catalog, so a renamed board or course
// gets its new address on its own. Two names that would give the same word get a few letters of their id added.
type Node = { id: string; kids: Map<string, Node> };
export type ListIds = { body?: string; program?: string; subject?: string };
export type ListPaths = { path: (ids: ListIds) => string | null; ids: (segs: string[]) => ListIds | null };

const memo = new WeakMap<Facet[], ListPaths>();
const key = (name: string, id: string, taken: Map<string, string>) => {
  let k = slug(name) || id.slice(0, 8);
  if (taken.has(k) && taken.get(k) !== id) k = `${k}-${id.slice(0, 4)}`;
  taken.set(k, id); return k;
};

export function listPaths(facets: Facet[]): ListPaths {
  const hit = memo.get(facets); if (hit) return hit;
  const root = new Map<string, Node>(); const names = new Map<string, string>(); // id → its word, per level
  const bodyTaken = new Map<string, string>(), progTaken = new Map<string, Map<string, string>>(), subjTaken = new Map<string, Map<string, string>>();
  // stable order: the same catalog always gives the same addresses
  const rows = [...facets].sort((a, b) => a.body_id.localeCompare(b.body_id) || a.program_id.localeCompare(b.program_id) || a.subject_id.localeCompare(b.subject_id));
  for (const f of rows) {
    let bk = names.get(`b:${f.body_id}`);
    if (!bk) { bk = key(f.body_short || f.body, f.body_id, bodyTaken); names.set(`b:${f.body_id}`, bk); root.set(bk, { id: f.body_id, kids: new Map() }); }
    const b = root.get(bk)!;
    let gk = names.get(`g:${f.program_id}`);
    if (!gk) { const t = progTaken.get(f.body_id) ?? new Map(); progTaken.set(f.body_id, t); gk = key(f.program, f.program_id, t); names.set(`g:${f.program_id}`, gk); b.kids.set(gk, { id: f.program_id, kids: new Map() }); }
    const g = b.kids.get(gk)!;
    let sk = names.get(`s:${f.program_id}:${f.subject_id}`);
    if (!sk) { const t = subjTaken.get(f.program_id) ?? new Map(); subjTaken.set(f.program_id, t); sk = key(f.subject, f.subject_id, t); names.set(`s:${f.program_id}:${f.subject_id}`, sk); g.kids.set(sk, { id: f.subject_id, kids: new Map() }); }
  }
  const out: ListPaths = {
    path: ({ body, program, subject }) => {
      if (!body) return null;
      const segs = [names.get(`b:${body}`)];
      if (program) segs.push(names.get(`g:${program}`));
      if (program && subject) segs.push(names.get(`s:${program}:${subject}`));
      if (segs.some((s) => !s) || (subject && !program)) return null;
      return `/pyq/${segs.join("/")}`;
    },
    ids: (segs) => {
      const b = root.get(segs[0] || ""); if (!b || segs.length > 3) return null;
      if (segs.length === 1) return { body: b.id };
      const g = b.kids.get(segs[1]); if (!g) return null;
      if (segs.length === 2) return { body: b.id, program: g.id };
      const s = g.kids.get(segs[2]); return s ? { body: b.id, program: g.id, subject: s.id } : null;
    },
  };
  memo.set(facets, out); return out;
}
