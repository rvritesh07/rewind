import Link from "next/link";
import type { Paper } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { loc, bodyLabel, langTag } from "@/lib/util";
import { SaveButton } from "./ClientBits";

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
      <Link className="pr-a" href={`/paper/${p.id}`}>
        <span className="pr-t"><b>{loc(lang, p.subject, p.subject_hi)}</b>{meta && <small>{meta}</small>}</span>
        <span className="pr-y">{p.year}</span>{!save && CHEV}
      </Link>
      {save && <SaveButton id={p.id} lang={lang} />}
    </article>
  );
}
