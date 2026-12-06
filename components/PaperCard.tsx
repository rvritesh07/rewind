import Link from "@/components/Link";
import type { Paper } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { loc, bodyLabel, langTag } from "@/lib/util";
import { PaperThumb, SaveButton } from "./ClientBits";

/** One paper as a card: the real top of page 1, then the title and year, where it's from, and a save button. The whole
 *  card opens the paper (downloading lives on the paper's own page).
 *  known: what the page already says (e.g. the university you filtered by), so each card doesn't repeat it; on a
 *  subject's own list the title is the exam (December exam, Main exam) instead of the subject again. */
export default function PaperCard({ p, i = 0, lang, known = {} }: { p: Paper; i?: number; lang: Lang; known?: { body?: boolean; program?: boolean; subject?: boolean } }) {
  const session = /^main exam$/i.test(p.variant) ? "" : p.variant.replace(/^Main exam\s*·\s*/i, "");
  const meta = [known.body ? "" : p.body_short || bodyLabel(lang, p), known.program ? "" : loc(lang, p.program, p.program_hi), known.subject ? "" : session, langTag(lang, p.language), p.memory_based ? DICT[lang].mem : ""]
    .filter(Boolean).filter((x, k, a) => a.indexOf(x) === k).join(" · ");
  const title = known.subject ? p.variant || (lang === "hi" ? "मुख्य परीक्षा" : "Main exam") : loc(lang, p.subject, p.subject_hi);
  // the top of the paper itself (board, exam, subject), so students see what they'll open; typed-out papers and files
  // that can't be drawn get the same header set in type
  const head = (
    <span className="pr-head">
      <b>{(p.body || p.body_short || "").toUpperCase()}</b>
      <i>{[p.program, /^main exam$/i.test(p.variant) ? "" : p.variant, `Examination ${p.year}`].filter(Boolean).join(" · ").toUpperCase()}</i>
      <strong>{p.subject.toUpperCase()}</strong>
    </span>
  );
  const href = `/paper/${p.id}`;
  // prefetch off: a list would otherwise build every paper page in advance (each one reads the database)
  return (
    <article className="pcard" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
      <span className="pc-thumb" aria-hidden="true">{p.file_path ? <PaperThumb id={p.id} wide first={i < 4} fallback={head} /> : head}</span>
      <div className="pc-body">
        <div className="pc-line"><Link className="pc-t" href={href} prefetch={false} aria-label={`${loc(lang, p.subject, p.subject_hi)} ${p.year}${session ? `, ${session}` : ""}`}>{title}</Link><span className="pc-y">{p.year}</span></div>
        {meta && <div className="pc-sub">{meta}</div>}
        <div className="pc-act"><span className="pc-open" aria-hidden="true">{lang === "hi" ? "पेपर खोलें" : "Open paper"}</span><SaveButton id={p.id} lang={lang} /></div>
      </div>
    </article>
  );
}
