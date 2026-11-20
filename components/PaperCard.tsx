import Link from "next/link";
import type { Paper } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { fmtSize, loc, bodyProgram, bodyLabel, langTag } from "@/lib/util";
import { SaveButton } from "./ClientBits";
import { IDl } from "./Icons";

// each subject gets its own steady colour, so a page of cards can be told apart at a glance
const hue = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };

/** known: what the page already says (e.g. the university you filtered by), so each card doesn't repeat it. */
export default function PaperCard({ p, i = 0, lang, known = {} }: { p: Paper; i?: number; lang: Lang; known?: { body?: boolean; program?: boolean } }) {
  const t = DICT[lang]; const hi = lang === "hi";
  const session = p.variant.replace(/^Main exam\s*·\s*/i, "").replace(/^Main exam$/i, hi ? "मुख्य परीक्षा" : "Main exam");
  return (
    <article className="pc2" style={{ animationDelay: `${Math.min(i, 10) * 35}ms`, ["--hue" as string]: hue(p.subject) }}>
      <div className="cover">
        <div className="top"><span className="ex">{known.body ? (known.program ? "" : loc(lang, p.program, p.program_hi)) : bodyProgram(bodyLabel(lang, p), loc(lang, p.program, p.program_hi))}</span><span className="yr">{p.year}</span></div>
        <Link href={`/paper/${p.id}`} className="ttl">{loc(lang, p.subject, p.subject_hi)}</Link>
        <div className="rw">{session}</div>
      </div>
      <div className="body">
        <div className="tags">
          {langTag(lang, p.language) && <span className="tag">{langTag(lang, p.language)}</span>}
          {p.memory_based && <span className="tag mem">{t.mem}</span>}
          {!p.has_content && p.file_size ? <span className="tag">{fmtSize(p.file_size)}</span> : null}
        </div>
        <div className="acts">
          <Link className="btn open" href={`/paper/${p.id}`}>{hi ? "पेपर खोलें" : "Open paper"}</Link>
          <a className="btn icon" href={p.has_content ? `/paper/${p.id}?dl=1` : `/api/download/${p.id}`} rel="nofollow" aria-label={t.download} title={t.download}><IDl /></a>
          <SaveButton id={p.id} lang={lang} />
        </div>
      </div>
    </article>
  );
}
