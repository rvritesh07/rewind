import Link from "next/link";
import type { Paper } from "@/lib/types";
import { DICT, type Lang } from "@/lib/i18n";
import { fmtSize, loc, bodyProgram, bodyLabel, langTag } from "@/lib/util";
import { SaveButton } from "./ClientBits";
import { IDl } from "./Icons";

const RING = <svg viewBox="0 0 60 30" preserveAspectRatio="none" aria-hidden="true"><path d="M5 17C4 8 20 3 33 3s23 5 22 13-14 12-28 11S5 24 7 14c1-5 7-8 13-10" /></svg>;

export default function PaperCard({ p, i = 0, lang }: { p: Paper; i?: number; lang: Lang }) {
  const t = DICT[lang];
  return (
    <article className="pc2" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
      <div className="cover">
        <div className="ex">{bodyProgram(bodyLabel(lang, p), loc(lang, p.program, p.program_hi))}</div>
        <Link href={`/paper/${p.id}`} className="ttl">{loc(lang, p.subject, p.subject_hi)}</Link>
        <div className="rw"><span>{p.variant}</span><span className="yr">{p.year}{RING}</span></div>
        <div className="lns" aria-hidden="true"><i /><i style={{ width: "80%" }} /><i style={{ width: "60%" }} /></div>
      </div>
      <div className="body">
        <div className="tags">
          {langTag(lang, p.language) && <span className="tag">{langTag(lang, p.language)}</span>}
          {p.has_solutions && <span className="tag ok">✓ {t.sol}</span>}
          {p.memory_based && <span className="tag mem">{t.mem}</span>}
          {!p.has_content && p.file_size ? <span className="tag">{fmtSize(p.file_size)}</span> : null}
        </div>
        <div className="acts">
          <a className="btn dl" href={`/api/download/${p.id}`} rel="nofollow"><IDl />{t.download}</a>
          <SaveButton id={p.id} lang={lang} />
        </div>
      </div>
    </article>
  );
}
