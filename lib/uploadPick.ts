// Small parts of the upload page (components/StudentUpload) that are easy to get wrong.
export type Body = { id: string; name: string; short_name: string | null; category_id: string };
const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** The boards, universities and exams a typed name most likely means, best first: its short name, then how the name begins, then any word in it. */
export function findBody<T extends Pick<Body, "name" | "short_name">>(list: T[], typed: string, n: number): T[] {
  const t = flat(typed); if (!t) return [];
  const score = (b: T) => {
    const s = flat(b.short_name || ""), m = flat(b.name);
    return s === t || m === t ? 0 : s.startsWith(t) ? 1 : m.startsWith(t) ? 2 : ` ${m}`.includes(` ${t}`) ? 3 : t.split(" ").every((w) => ` ${m} ${s}`.includes(` ${w}`)) ? 4 : t.length > 2 && m.includes(t) ? 5 : 9;
  };
  return list.map((b) => [score(b), b] as const).filter(([k]) => k < 9).sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length).slice(0, n).map(([, b]) => b);
}
/** The page at `from` goes to where `to` is; the ones between make room. */
export function movePage<T>(pages: T[], from: number, to: number): T[] { const p = [...pages]; p.splice(to, 0, ...p.splice(from, 1)); return p; }
