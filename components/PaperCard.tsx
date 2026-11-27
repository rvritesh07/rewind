import Link from "next/link";
import type { Paper } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { loc, bodyLabel, langTag } from "@/lib/util";
import { PaperThumb, SaveButton } from "./ClientBits";

const DOC = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>;
const CHEV = <svg className="pr-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>;

/** One paper as a row in a list: subject, where it's from, the year. The whole row opens it; downloading and saving
 *  live on the paper's own page (save: a bookmark at the end, for the Saved list).
 *  known: what the page already says (e.g. the university you filtered by), so each row doesn't repeat it. */
export default function PaperCard({ p, i = 0, lang, known = {}, save = false }: { p: Paper; i?: number; lang: Lang; known?: { body?: boolean; program?: boolean }; save?: boolean }) {
  const session = /^main exam$/i.test(p.variant) ? "" : p.variant.replace(/^Main exam\s*·\s*/i, "");
  const meta = [known.body ? "" : p.body_short || bodyLabel(lang, p), known.program ? "" : loc(lang, p.program, p.program_hi), session, langTag(lang, p.language), p.memory_based ? DICT[lang].mem : ""]
    .filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).join(" · ");
  return (
    <article className="prow" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
      {/* prefetch off: a list would otherwise build every paper page in advance (each one reads the database) */}
      <Link className="pr-a" href={`/paper/${p.id}`} prefetch={false}>
        {/* the first page, so papers with the same name ("Question Paper") can be told apart at a glance */}
        <span className="pr-th" aria-hidden="true">{p.file_path ? <PaperThumb id={p.id} fallback={DOC} /> : DOC}</span>
        <span className="pr-t"><b>{loc(lang, p.subject, p.subject_hi)}</b>{meta && <small>{meta}</small>}</span>
        <span className="pr-y">{p.year}</span>{!save && CHEV}
      </Link>
      {save && <SaveButton id={p.id} lang={lang} />}
    </article>
  );
}
