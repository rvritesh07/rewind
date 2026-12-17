import { getWanted, yearSpan } from "@/lib/wanted";
import type { Lang } from "@/lib/i18n";

// "Students are waiting for": the papers asked for most that aren't on Rewind yet, on the upload page beside the form.
// Read-only on purpose — the upload box is right there, and a row that opened something else would send away the one
// person who came here to give a paper.
// students type the semester freehand: "6", "Sem 6", "Semester 3". Only a bare number needs the word.
const sem = (v: string | null, hi: boolean) => (!v ? "" : /^\d{1,2}$/.test(v.trim()) ? (hi ? `सेम ${v.trim()}` : `Sem ${v.trim()}`) : v.trim());

export default async function Wanted({ lang }: { lang: Lang }) {
  const list = await getWanted(5);
  if (list.length < 2) return null; // one lonely row says less than no card at all
  const hi = lang === "hi";
  return (
    <div className="rw-card upz-want">
      <h2>{hi ? "छात्र इनका इंतज़ार कर रहे हैं" : "Students are waiting for"}</h2>
      <ul>
        {list.map((w, i) => {
          const years = yearSpan(w.years);
          const where = [w.body, w.course, years].filter(Boolean).join(" · ");
          return (
            <li key={i}>
              <span className="n">{w.n}</span>
              <b>{[w.subject, sem(w.semester, hi)].filter(Boolean).join(" · ")}</b>
              {where && <small>{where}</small>}
            </li>
          );
        })}
      </ul>
      <p className="upz-want-foot">{hi ? "इनमें से कोई आपके पास है? जोड़ दीजिए।" : "Got one of these? Upload it."}</p>
    </div>
  );
}
