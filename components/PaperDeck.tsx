// Hero: a calm, still stack of real papers. The top sheet is the newest paper, printed like the top of an exam
// paper (full university / exam name, course, semester, year) and opens it on tap. No motion.
import Link from "next/link";

export type DeckCard = { id: string; body: string; line: string; subject: string; year: number; tint: string };

export default function PaperDeck({ cards, label }: { cards: DeckCard[]; label: { open: string; avail: string } }) {
  const show = cards.slice(0, 3);
  if (!show.length) return null;
  return (
    <div className="deck still">
      {show.map((c, k) => k).reverse().map((k) => {
        const c = show[k]; const top = k === 0;
        return (
          <article key={c.id} className={`dk dk${k}`} style={{ ["--tint" as string]: c.tint }} aria-hidden={!top}>
            <header><span className="dk-org">{c.body}</span><span className="dk-line">{c.line}</span></header>
            <div className="dk-sub">{c.subject}</div>
            <div className="dk-rule"><span>Time: 3 hrs</span><span>{c.year}</span></div>
            <div className="dk-q">{[92, 78, 86, 64].map((w, n) => <p key={n}><b>{n + 1}.</b><i style={{ width: `${w}%` }} /></p>)}</div>
            {top && <Link className="dk-open" href={`/paper/${c.id}`}>{label.open} →</Link>}
          </article>
        );
      })}
    </div>
  );
}
