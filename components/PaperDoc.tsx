import type { Paper } from "@/lib/types";
import type { Figure, Part, PaperContent, Question } from "@/lib/rebuild/types";
import { optionCols, tidyContent } from "@/lib/rebuild/options";
import "./paperdoc.css";

// A rebuilt paper laid out like a printed board paper: roll-number boxes and code, centred header,
// time and marks between rules, boxed instructions, centred section heads, marks in a right-hand column,
// MCQ options in an aligned grid, and a light "Rewind" watermark that also prints.
const LETTERS = "abcdefghij";
function Text({ t }: { t: string }) {
  return <p className="pd-text">{t.split("\n").map((x, i) => <span key={i}>{i > 0 && <br />}{x}</span>)}</p>;
}
function Figs({ f }: { f?: Figure[] }) {
  const ok = (f || []).filter((x) => x.src); if (!ok.length) return null;
  return <div className="pd-figs">{ok.map((x, i) => (
    <figure key={i}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={x.src} width={x.w} height={x.h} alt={x.caption || "Figure from the question paper"} style={{ width: `${Math.round((x.w || 600) * 0.75)}px` }} />{/* not lazy: it must be loaded for printing / PDF */}
      {x.caption && <figcaption>{x.caption}</figcaption>}
    </figure>))}</div>;
}
const noFig = (q: { figure?: boolean; figures?: Figure[] }) => q.figure && !(q.figures || []).some((x) => x.src);
function Options({ o }: { o: string[] }) {
  return (
    <div className={`pd-opts c${optionCols(o)}`}>
      {o.map((x, i) => <div className="pd-opt" key={i}><span className="pd-ol">({LETTERS[i]})</span><span>{x}</span></div>)}
    </div>
  );
}
function Parts({ p }: { p: Part[] }) {
  return (
    <ol className="pd-parts">
      {p.map((x, i) => (
        <li key={i} className="pd-part">
          <span className="pd-pn">({x.n})</span>
          <div className="pd-body">{x.text && <Text t={x.text} />}<Figs f={x.figures} />{x.options && x.options.length > 0 && <Options o={x.options} />}</div>
          <span className="pd-m">{x.marks ?? ""}</span>
        </li>
      ))}
    </ol>
  );
}
function Q({ q, id }: { q: Question; id?: string }) {
  return (
    <li className="pd-q" id={id}>
      <span className="pd-n">{q.n}.</span>
      <div className="pd-body">
        {q.text && <Text t={q.text} />}
        <Figs f={q.figures} />
        {noFig(q) && <p className="pd-fig">[Figure — see the original paper]</p>}
        {q.options && q.options.length > 0 && <Options o={q.options} />}
        {q.parts && q.parts.length > 0 && <Parts p={q.parts} />}
        {q.alt && (<>
          <p className="pd-or"><span>OR</span></p>
          {q.alt.text && <Text t={q.alt.text} />}
          <Figs f={q.alt.figures} />
          {q.alt.options && q.alt.options.length > 0 && <Options o={q.alt.options} />}
          {q.alt.parts && q.alt.parts.length > 0 && <Parts p={q.alt.parts} />}
        </>)}
      </div>
      <span className={`pd-m${q.marksText ? " wide" : ""}`}>{q.marksText || q.marks || ""}</span>
    </li>
  );
}

export default function PaperDoc({ p, c: raw }: { p: Paper; c: PaperContent }) {
  const c = tidyContent(raw);
  const hi = c.lang === "hi";
  return (
    <article className="pdoc" lang={hi ? "hi" : "en"}>
      <div className="pd-top">
        <div className="pd-roll"><span>Roll No.</span><span className="pd-boxes" aria-hidden>{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</span></div>
        {c.code && <div className="pd-codebox">Code No. <b>{c.code}</b></div>}
      </div>
      <header className="pd-head">
        <p className="pd-board">{p.body.toUpperCase()}</p>
        {p.body_hi && <p className="pd-board-hi">{p.body_hi}</p>}
        <p className="pd-prog">{[p.program, p.variant !== "Main exam" ? p.variant : null, p.year ? `Examination ${p.year}` : null].filter(Boolean).join(" · ")}</p>
        <h2>{p.subject}</h2>
        {c.title && c.title.toLowerCase() !== p.subject.toLowerCase() && <p className="pd-sub">{c.title}</p>}
      </header>
      <div className="pd-meta"><span>{c.time ? `Time allowed: ${c.time}` : ""}</span><span>{c.maxMarks ? `Maximum Marks: ${c.maxMarks}` : ""}</span></div>
      {c.instructions.length > 0 && (
        <section className="pd-instr"><h3>General Instructions:</h3><ol type="i">{c.instructions.map((t, i) => <li key={i}>{t}</li>)}</ol></section>
      )}
      {c.sections.map((s, i) => (
        <section key={i} className="pd-sec">
          {s.title && <h3 className="pd-st"><span>{s.title.replace(/^(section|part)\s*[-–:.]?\s*/i, (_m, w: string) => `${w.toUpperCase()} – `)}</span></h3>}
          {(s.note || s.marksText) && <p className="pd-note"><span>{s.note}</span>{s.marksText && <b className="pd-sm">{s.marksText}</b>}</p>}
          <ol className="pd-qs">{s.questions.map((q, j) => <Q key={j} q={q} id={`q${i}-${j}`} />)}</ol>{/* q<section>-<question>: where the question search links to */}
        </section>
      ))}
      <p className="pd-end">✱ ✱ ✱</p>
    </article>
  );
}
