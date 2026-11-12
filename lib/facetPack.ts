import type { Facet } from "./types";

// The catalog (one row per board / class / subject / year / session — thousands of rows) used to travel to the browser
// as full objects, every row repeating its ids and names: 3.4 MB of HTML on the home page. Packed, each board, class,
// subject and session name is written once and the rows are plain numbers pointing at them. Same data, same Facet[]
// after unpacking.
export type PackedFacets = {
  v: 1;
  cats: string[];
  bodies: Array<[id: string, name: string, short: string, hi: string | null]>;
  progs: Array<[id: string, name: string, hi: string | null]>;
  subs: Array<[id: string, name: string, hi: string | null]>;
  vars: string[];
  rows: number[]; // 7 numbers per row: cat, body, program, subject, year, variant (-1 = none), n
};

export function packFacets(facets: Facet[]): PackedFacets {
  const p: PackedFacets = { v: 1, cats: [], bodies: [], progs: [], subs: [], vars: [], rows: [] };
  const ix = new Map<string, number>();
  const at = <T,>(kind: string, key: string, list: T[], make: () => T) => {
    const k = `${kind}|${key}`; let i = ix.get(k);
    if (i === undefined) { i = list.length; list.push(make()); ix.set(k, i); }
    return i;
  };
  for (const f of facets) {
    p.rows.push(
      at("c", f.category_id, p.cats, () => f.category_id),
      at("b", f.body_id, p.bodies, () => [f.body_id, f.body, f.body_short, f.body_hi]),
      at("p", f.program_id, p.progs, () => [f.program_id, f.program, f.program_hi]),
      at("s", f.subject_id, p.subs, () => [f.subject_id, f.subject, f.subject_hi]),
      f.year,
      f.variant == null ? -1 : at("v", f.variant, p.vars, () => f.variant!),
      f.n,
    );
  }
  return p;
}

export function unpackFacets(p: PackedFacets | Facet[] | null | undefined): Facet[] {
  if (!p) return [];
  if (Array.isArray(p)) return p; // already unpacked (older callers)
  const out: Facet[] = new Array(p.rows.length / 7);
  for (let i = 0, r = 0; i < p.rows.length; i += 7, r++) {
    const b = p.bodies[p.rows[i + 1]], g = p.progs[p.rows[i + 2]], s = p.subs[p.rows[i + 3]], v = p.rows[i + 5];
    out[r] = {
      category_id: p.cats[p.rows[i]], body_id: b[0], body: b[1], body_short: b[2], body_hi: b[3],
      program_id: g[0], program: g[1], program_hi: g[2], subject_id: s[0], subject: s[1], subject_hi: s[2],
      year: p.rows[i + 4], ...(v >= 0 ? { variant: p.vars[v] } : {}), n: p.rows[i + 6],
    };
  }
  return out;
}
