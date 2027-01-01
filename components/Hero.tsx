import type { ReactNode } from "react";
import Link from "@/components/Link";
import "./hero.css";

/** The yellow opening a page starts with: its title, one line, and a drawing (components/Scene, components/Doodle). */
export default function Hero({ title, lead, art, children }: { title: string; lead?: ReactNode; art: ReactNode; children?: ReactNode }) {
  return (
    <header className="hx">
      <div className="hx-t"><h1>{title}</h1>{lead && <p>{lead}</p>}</div>
      {art}
      {children && <div className="hx-more">{children}</div>}
    </header>);
}

export type Tile = { art: ReactNode; t: string; s?: ReactNode; href?: string };
/** Drawings with a bold line and a short one: steps in order, or places to go when they have an href. */
export function Tiles({ items, label, row = false }: { items: Tile[]; label?: string; row?: boolean }) {
  return (
    <ul className={`tls${row ? " row" : ""}`} aria-label={label}>{items.map((x) => {
      const inner = <>{x.art}<span className="tls-t"><b>{x.t}</b>{x.s && <small>{x.s}</small>}</span></>;
      return <li key={x.t}>{x.href ? <Link className="tl go" href={x.href}>{inner}</Link> : <div className="tl">{inner}</div>}</li>;
    })}</ul>);
}
