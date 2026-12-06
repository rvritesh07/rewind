import { Children, isValidElement, type ReactNode } from "react";
import Link from "@/components/Link";
import { SITE } from "@/lib/site";
import { slug } from "@/lib/util";

// The site's info pages (About, Contact, Privacy, Terms, Refunds, Shipping, Removal), in the prototype's page pattern:
// crumbs, a big title with a short line, "On this page" links when there are several sections, short cards instead of
// long paragraphs, and a way to reach us at the end.
export function InfoPage({ title, lead, updated, help = true, children }: { title: string; lead: ReactNode; updated?: string; help?: boolean; children: ReactNode }) {
  const toc = Children.toArray(children).flatMap((c) => (isValidElement<{ title?: string }>(c) && c.props.title ? [c.props.title] : []));
  return (
    <main className="wrap rw-page info">
      <nav className="rw-crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span className="sep" aria-hidden="true">/</span><span aria-current="page">{title}</span></nav>
      <header className="rw-ph"><div><h1>{title}</h1><p>{lead}</p>{updated && <small className="info-up">Updated {updated}</small>}</div></header>
      {toc.length >= 4 && (
        <nav className="rw-chips info-toc" aria-label="On this page">
          {toc.map((t) => <a key={t} className="rw-chip" href={`#${slug(t)}`}>{t}</a>)}
        </nav>
      )}
      {children}
      {help && (
        <aside className="rw-card info-help">
          <div><b>Still have a question?</b><span>We reply within 2 working days.</span></div>
          <a className="rw-btn ink" href={`mailto:${SITE.email}`}>Email us</a>
        </aside>
      )}
    </main>);
}
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="info-sec" id={title ? slug(title) : undefined}>{title && <h2>{title}</h2>}{children}</section>;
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
export const Mail = ({ to, children }: { to: string; children?: ReactNode }) => <a href={`mailto:${to}`}>{children || to}</a>;
