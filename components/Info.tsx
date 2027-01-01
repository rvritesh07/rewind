import { Children, isValidElement, type ReactNode } from "react";
import Link from "@/components/Link";
import Hero from "@/components/Hero";
import { SITE } from "@/lib/site";
import { slug } from "@/lib/util";

// The site's info pages (About, Help & FAQs, Contact, Privacy, Terms, Refunds, Shipping, Removal), in the prototype's page pattern:
// a big title with a short line (on yellow with a drawing, when the page has one), "On this page" links when there are several sections, short cards instead of
// long paragraphs, and a way to reach us at the end.
export function InfoPage({ title, lead, art, updated, help = true, hi = false, children }: { title: string; lead: ReactNode; art?: ReactNode; updated?: string; help?: boolean; hi?: boolean; children: ReactNode }) {
  const toc = Children.toArray(children).flatMap((c) => (isValidElement<{ title?: string }>(c) && c.props.title ? [c.props.title] : []));
  return (
    <main className="wrap rw-page info">
      {art ? <Hero title={title} lead={lead} art={art} /> : <header className="rw-ph"><div><h1>{title}</h1><p>{lead}</p>{updated && <small className="info-up">Updated {updated}</small>}</div></header>}
      {toc.length >= 4 && (
        <nav className="rw-chips info-toc" aria-label="On this page">
          {toc.map((t) => <a key={t} className="rw-chip" href={`#${at(t)}`}>{t}</a>)}
        </nav>
      )}
      {children}
      {help && (
        <aside className="rw-card info-help">
          <div><b>{hi ? "अभी भी कोई सवाल है?" : "Still have a question?"}</b><span>{hi ? "हम 2 कामकाजी दिनों में जवाब देते हैं।" : "We reply within 2 working days."}</span></div>
          <a className="rw-btn ink" href={`mailto:${SITE.email}`}>{hi ? "ईमेल करें" : "Email us"}</a>
        </aside>
      )}
    </main>);
}
export function Section({ title, art, children }: { title?: string; art?: ReactNode; children: ReactNode }) {
  return <section className="info-sec" id={title ? at(title) : undefined}>{title && <h2 className={art ? "with-art" : undefined}>{art}{title}</h2>}{children}</section>;
}
/** Cards in a grid: each a short bold line and one sentence, optionally a link that makes the whole card a button. */
export function Cards({ items, steps }: { items: { t: string; d: ReactNode; href?: string }[]; steps?: boolean }) {
  return (
    <ul className={`info-cards${steps ? " steps" : ""}`}>{items.map((x) => <li key={x.t}>{x.href
      ? <Link href={x.href} className="info-card go"><b>{x.t}</b><span>{x.d}</span><i aria-hidden="true">→</i></Link>
      : <div className="info-card"><b>{x.t}</b><span>{x.d}</span></div>}</li>)}</ul>);
}
/** Two-column rows: what · why (a compact table that reads well on phones). */
export function Rows({ items }: { items: [string, ReactNode][] }) {
  return <dl className="info-rows">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
const at = (t: string) => slug(t) || t.replace(/\s+/g, "-"); // a Hindi heading keeps its own letters
export const Mail = ({ to, children }: { to: string; children?: ReactNode }) => <a href={`mailto:${to}`}>{children || to}</a>;
