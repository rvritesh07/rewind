import type { ReactNode } from "react";
import Link from "@/components/Link";

// The site's info pages (About, Contact, Privacy, Terms, Removal): a title, one line under it, then short cards —
// a bold line and a sentence each — instead of long paragraphs.
export function InfoPage({ title, lead, updated, children }: { title: string; lead: ReactNode; updated?: string; children: ReactNode }) {
  return (
    <main className="wrap info">
      <header className="info-top"><h1>{title}</h1><p>{lead}</p>{updated && <small>Updated {updated}</small>}</header>
      {children}
    </main>);
}
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="info-sec">{title && <h2>{title}</h2>}{children}</section>;
}
/** Cards in a grid: each a short bold line and one sentence, optionally a link that makes the whole card a button. */
export function Cards({ items }: { items: { t: string; d: ReactNode; href?: string }[] }) {
  return (
    <ul className="info-cards">{items.map((x) => <li key={x.t}>{x.href
      ? <Link href={x.href} className="info-card go"><b>{x.t}</b><span>{x.d}</span><i aria-hidden="true">→</i></Link>
      : <div className="info-card"><b>{x.t}</b><span>{x.d}</span></div>}</li>)}</ul>);
}
/** Two-column rows: what · why (a compact table that reads well on phones). */
export function Rows({ items }: { items: [string, ReactNode][] }) {
  return <dl className="info-rows">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}
export const Mail = ({ to, children }: { to: string; children?: ReactNode }) => <a href={`mailto:${to}`}>{children || to}</a>;
