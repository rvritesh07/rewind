// The finder's catalog built from the cached paper list (lib/paperIndex) and the names of boards, classes and subjects.
// Kept apart from paperIndex (server only) so it can be tested.
import type { Facet } from "./types";

export type Packed = { v: 1; subs: string[]; vars: string[]; langs: string[]; ids: string[]; rows: number[] }; // rows: 6 per paper
export const STEP = 6;
/** subject id → [category, body id, body, body short, body hi, program id, program, program hi, subject, subject hi] */
export type Names = Record<string, [string, string, string, string, string | null, string, string, string | null, string, string | null]>;

/** The finder's catalog (one row per board · class · subject · year · session, with how many papers) from the cached
 *  list and names: ~9k reads when the catalog changes, instead of the joined count over every paper (~45k). */
export function facetsFrom(data: { index: Packed; names?: Names }): Facet[] {
  const P = data.index, N = data.names; if (!N) throw new Error("no names in this copy");
  const m = new Map<string, Facet>();
  for (let i = 0; i < P.ids.length; i++) {
    const o = i * STEP; const sid = P.subs[P.rows[o]], nm = N[sid]; if (!nm) continue;
    const year = P.rows[o + 1], variant = P.vars[P.rows[o + 2]]; const k = `${sid}|${year}|${variant}`;
    const f = m.get(k); if (f) { f.n++; continue; }
    m.set(k, { category_id: nm[0], body_id: nm[1], body: nm[2], body_short: nm[3], body_hi: nm[4], program_id: nm[5], program: nm[6], program_hi: nm[7], subject_id: sid, subject: nm[8], subject_hi: nm[9], year, variant, n: 1 });
  }
  return [...m.values()];
}
