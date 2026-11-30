import Link from "@/components/Link";
import type { Paper } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { loc, bodyLabel, langTag } from "@/lib/util";
import { PaperThumb, SaveButton } from "./ClientBits";

const CHEV = <svg className="pr-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>;

/** One paper as a row in a list: subject, where it's from, the year. The whole row opens it; downloading and saving
 *  live on the paper's own page (save: a bookmark at the end, for the Saved list).
 *  known: what the page already says (e.g. the university you filtered by), so each row doesn't repeat it. */
export default function PaperCard({ p, i = 0, lang, known = {}, save = false }: { p: Paper; i?: number; lang: Lang; known?: { body?: boolean; program?: boolean }; save?: boolean }) {
  const session = /^main exam$/i.test(p.variant) ? "" : p.variant.replace(/^Main exam\s*·\s*/i, "");
  const meta = [known.body ? "" : p.body_short || bodyLabel(lang, p), known.program ? "" : loc(lang, p.program, p.program_hi), session, langTag(lang, p.language), p.memory_based ? DICT[lang].mem : ""]
    .filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).join(" · ");
  // the top of the paper itself (board, exam, subject), wide, so students see what they'll open; typed-out papers and
  // files that can't be drawn get the same header set in type
  const head = (
    <span className="pr-head">
      <b>{(p.body || p.body_short || "").toUpperCase()}</b>
      <i>{[p.program, /^main exam$/i.test(p.variant) ? "" : p.variant, `Examination ${p.year}`].filter(Boolean).join(" · ").toUpperCase()}</i>
      <strong>{p.subject.toUpperCase()}</strong>
    </span>
  );
  const pic = <span className="pr-wide" aria-hidden="true">{p.file_path ? <PaperThumb id={p.id} wide first={i < 4} fallback={head} /> : head}</span>;
  const t = <span className="pr-t"><b>{loc(lang, p.subject, p.subject_hi)}</b>{meta && <small>{meta}</small>}</span>, y = <span className="pr-y">{p.year}</span>;
  // lists: subject on the left, year on the right; Saved: the year chip first, then the subject and where it's from
  const line = save ? <span className="pr-line">{y}{t}</span> : <span className="pr-line">{t}{y}{CHEV}</span>;
  const href = `/paper/${p.id}`;
  // prefetch off: a list would otherwise build every paper page in advance (each one reads the database)
  if (save) return ( // Saved list: the details on the left, the bookmark on the right (a button can't sit inside the link)
    <article className="prow pr-card pr-saved" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
      <Link className="pr-a pr-pic" href={href} prefetch={false} tabIndex={-1} aria-hidden="true">{pic}</Link>
      <div className="pr-foot"><Link className="pr-a" href={href} prefetch={false}>{line}</Link><SaveButton id={p.id} lang={lang} /></div>
    </article>
  );
  return (
    <article className="prow pr-card" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
      <Link className="pr-a" href={href} prefetch={false}>{pic}{line}</Link>
    </article>
  );
}
