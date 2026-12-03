import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "@/components/Link";
import { permanentRedirect, redirect } from "next/navigation";
import RequestPaper from "@/components/RequestPaper";
import QuestionSearch from "@/components/QuestionSearch";
import SkyFinder from "@/components/sky/SkyFinder";
import PaperCard from "@/components/PaperCard";
import { BigSearch } from "@/components/ClientBits";
import { closestToSearch, getCategories, getFacetsPacked, getNotes, searchPapers } from "@/lib/data";
import { unpackFacets } from "@/lib/facetPack";
import { requestFromSearch } from "@/lib/paperSearch";
import { getLang } from "@/lib/lang";
import { DICT } from "@/lib/i18n";
import { bodyLabel, fullAndShort, loc, paperTitle, parseFilters as parse, shortOf } from "@/lib/util";
import { SITE } from "@/lib/site";
import type { Facet } from "@/lib/types";
import type { Filters } from "@/lib/types";
import { listPaths, type ListPaths } from "@/lib/listPath";

export const dynamic = "force-dynamic";
type SP = { [k: string]: string | string[] | undefined };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
// only a board / course / subject picked: the list has a readable address (/pyq/skmu/bca), see lib/listPath
const idsOnly = (f: Filters) => !!f.body && Object.entries(f).every(([k, v]) => !v || k === "body" || k === "program" || k === "subject");
/** A course or subject picked without its board (old links: /papers?program=…) gets its board, so it has one address. */
const withBody = (facets: Facet[], f: Filters): Filters => f.body || !(f.program || f.subject) ? f
  : { ...f, body: facets.find((x) => (f.subject ? x.subject_id === f.subject : x.program_id === f.program))?.body_id };
const clean = (P: ListPaths, f: Filters, page = 1) => { const c = idsOnly(f) ? P.path(f) : null; return c ? `${c}${page > 1 ? `?page=${page}` : ""}` : null; };
const href = (f: Filters, page = 1, P?: ListPaths) => { const c = P && clean(P, f, page); if (c) return c; const p = new URLSearchParams(); Object.entries(f).forEach(([k, v]) => v && p.set(k, String(v))); if (page > 1) p.set("page", String(page)); const s = p.toString(); return `/papers${s ? `?${s}` : ""}`; };

async function labels(f: Filters) {
  const [packed, cats] = await Promise.all([getFacetsPacked(), getCategories()]);
  const facets = unpackFacets(packed);
  const lang = await getLang();
  const fb = facets.find((x) => (f.subject ? x.subject_id === f.subject : f.program ? x.program_id === f.program : x.body_id === f.body));
  const cat = cats.find((c) => c.id === (f.category || fb?.category_id));
  return {
    facets, packed, cats, lang,
    category: cat ? loc(lang, cat.name, cat.name_hi) : undefined,
    body: fb && (f.body || f.program || f.subject) ? bodyLabel(lang, fb) : undefined,
    program: fb && (f.program || f.subject) ? loc(lang, fb.program, fb.program_hi) : undefined,
    subject: fb && f.subject ? loc(lang, fb.subject, fb.subject_hi) : undefined,
    bodyId: fb?.body_id,
    // English pages lead with the short name students search with (SKMU, DU); the full name stays alongside
    short: lang === "en" && fb && (f.body || f.program || f.subject) ? shortOf(fb) : null,
    full: lang === "en" && fb && (f.body || f.program || f.subject) ? fullAndShort(fb) : undefined,
  };
}
type Picks = Pick<Filters, "category" | "body" | "program" | "session" | "subject" | "year">;
const matchOf = (facets: Facet[], f: Picks) => facets.filter((x) => (!f.category || x.category_id === f.category) && (!f.body || x.body_id === f.body) && (!f.program || x.program_id === f.program)
  && (!f.session || x.variant === f.session) && (!f.subject || x.subject_id === f.subject) && (!f.year || x.year === f.year));
/** "15 SKMU BCA question papers, 2019–2025, across 12 subjects." — what this list holds, for search results. */
function describe(name: string, rows: Facet[], f: Picks) {
  const n = rows.reduce((a, x) => a + x.n, 0); if (!n) return undefined;
  const ys = rows.map((x) => x.year).filter(Boolean), lo = Math.min(...ys), hi = Math.max(...ys);
  const subj = new Set(rows.map((x) => x.subject_id)).size;
  return `${n.toLocaleString("en-IN")} ${name} question paper${n === 1 ? "" : "s"}${!f.year && ys.length ? (lo === hi ? ` from ${lo}` : `, ${lo}–${hi}`) : ""}${!f.subject && subj > 1 ? `, across ${subj} subjects` : ""}. Read free online or download the PDF.`;
}

export async function generateMetadata(props: { searchParams: Promise<SP> }): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const f = parse(searchParams);const l = await labels(f);
  const name = f.q || [l.short || l.body, l.program, f.session, l.subject, f.year].filter(Boolean).join(" ") || l.category;
  const canon = clean(listPaths(l.facets), withBody(l.facets, f)) || (Object.values(f).some(Boolean) ? undefined : "/papers");
  const full = !f.q && l.short && l.full ? [l.full, l.program, f.session, l.subject, f.year].filter(Boolean).join(" ") : name;
  const description = f.q ? undefined : describe(full || "previous year", matchOf(l.facets, f), f);
  return { title: name ? `${name} Previous Year Question Papers PDF${!f.q && l.short ? ` – ${l.full?.replace(/ \([^)]*\)$/, "")}` : ""}` : "All Previous Year Question Papers",
    ...(description ? { description } : {}), ...(canon ? { alternates: { canonical: canon } } : {}) };
}

// "Nothing found": a blank paper with a magnifying glass over it, drawn like the other empty screens (white shapes on
// the sky, one dark detail)
const NOT_FOUND_ART = <svg className="sv-art" viewBox="0 0 120 92" aria-hidden="true" focusable="false">
  <g transform="rotate(-6 50 46)"><rect x="26" y="8" width="52" height="68" rx="6" fill="#fff" fillOpacity=".95" />
    <g fill="#141B34" fillOpacity=".12"><rect x="35" y="20" width="26" height="4" rx="2" /><rect x="35" y="31" width="34" height="3" rx="1.5" /><rect x="35" y="40" width="30" height="3" rx="1.5" /><rect x="35" y="49" width="22" height="3" rx="1.5" /></g></g>
  <circle cx="78" cy="56" r="17" fill="#fff" fillOpacity=".35" stroke="#fff" strokeWidth="6" />
  <path d="M90.5 68.5 103 81" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
  <path d="M73.5 51.5a4.6 4.6 0 1 1 6.4 4.2c-1.3.6-1.9 1.4-1.9 2.8v1" fill="none" stroke="#141B34" strokeWidth="2.6" strokeLinecap="round" /><circle cx="78" cy="64.2" r="1.7" fill="#141B34" />
</svg>;

export default async function PapersPage(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  const f = parse(searchParams);
  const page = Math.max(1, Number(one(searchParams.page)) || 1);
  // the old address of a board / course / subject list moves for good to its readable one (search engines follow)
  const facets = unpackFacets(await getFacetsPacked()); const P = listPaths(facets);
  if (!one(searchParams._clean)) { const c = clean(P, withBody(facets, f), page); if (c) permanentRedirect(c); }
  const [{ items, hasMore, total: found }, l] = await Promise.all([searchPapers(f, page), labels(f)]);
  const t = DICT[l.lang];
  const notes = l.bodyId ? await getNotes(l.bodyId) : [];
  // a search that found nothing: offer the closest lists instead of a dead end
  const near = f.q && !items.length && page === 1 ? await closestToSearch(f.q) : [];
  const shownNotes = notes.filter((n) => !f.year || n.year === f.year);
  const hi = l.lang === "hi";
  // how many papers match (exact for finder picks, from the catalog; for a text search, what this page found)
  const matching = matchOf(l.facets, f);
  const total = f.q ? null : matching.reduce((a, x) => a + x.n, 0);
  // the finder's last step led to exactly one paper: open it instead of a list of one (the redirect replaces this
  // address, so Back returns to where the search started)
  if (one(searchParams.open1) === "1" && items.length === 1 && !hasMore && page === 1) redirect(`/paper/${items[0].id}`);
  const nFound = found ?? items.length;const plus = found === undefined && hasMore ? "+" : "";
  const countText = f.q ? (items.length ? (hi ? `${nFound.toLocaleString("en-IN")}${plus} पेपर मिले` : `${nFound.toLocaleString("en-IN")}${plus} paper${nFound === 1 && !plus ? "" : "s"} found`) : "")
    : total ? (hi ? `${total.toLocaleString("en-IN")} पेपर` : `${total.toLocaleString("en-IN")} paper${total === 1 ? "" : "s"}`) : "";
  // nothing picked yet: offer the busiest boards and classes instead of a random newest-first list
  const nothing = !Object.values(f).some(Boolean) && page === 1;
  const popular = nothing ? [...l.facets.reduce((m, x) => { const k = `${x.body_id}|${x.program_id}`; const c = m.get(k); if (c) c.n += x.n; else m.set(k, { body: x.body_id, program: x.program_id, label: ((b, g) => (g.toLowerCase().startsWith(b.toLowerCase()) ? g : `${b} ${g}`))(x.body_short || x.body, loc(l.lang, x.program, x.program_hi)), n: x.n }); return m; }, new Map<string, { body: string; program: string; label: string; n: number }>()).values()]
    .sort((a, b) => b.n - a.n).slice(0, 10) : [];
  const title = f.q ? `“${f.q}”` : [l.full || l.body, l.program, f.session, l.subject, f.year].filter(Boolean).join(" ") || l.category;
  // for search engines: where this list sits (breadcrumbs) and the papers on it
  const crumbs = l.bodyId && !f.q ? [
    { name: l.full || l.body || "", path: P.path({ body: l.bodyId }) },
    ...(f.program ? [{ name: l.program || "", path: P.path({ body: l.bodyId, program: f.program }) }] : []),
    ...(f.program && f.subject ? [{ name: l.subject || "", path: P.path({ body: l.bodyId, program: f.program, subject: f.subject }) }] : []),
  ].filter((c) => c.name && c.path) : [];
  const ld = !f.q && items.length ? [
    ...(crumbs.length ? [{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Papers", item: `${SITE.url}/papers` },
      ...crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 2, name: c.name, ...(i < crumbs.length - 1 ? { item: `${SITE.url}${c.path}` } : {}) }))] }] : []),
    { "@context": "https://schema.org", "@type": "CollectionPage", name: `${title} Previous Year Question Papers`, ...(total ? { numberOfItems: total } : {}),
      mainEntity: { "@type": "ItemList", itemListElement: items.slice(0, 30).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE.url}/paper/${p.id}`, name: `${paperTitle(p)} Question Paper` })) } },
  ] : [];
  const order: (keyof Filters)[] = ["category", "body", "program", "session", "subject", "year", "q"];
  const chips = order.filter((k) => f[k]).map((k) => {
    const next: Filters = { ...f }; const i = order.indexOf(k);
    order.slice(i, k === "year" || k === "q" ? i + 1 : 6).forEach((x) => delete next[x]);
    const text = k === "category" ? l.category : k === "body" ? l.body : k === "program" ? l.program : k === "session" ? f.session : k === "subject" ? l.subject : k === "q" ? `“${f.q}”` : String(f.year);
    return { k, text: text || "…", to: href(next, 1, P) };
  });

  return (
    <main className="wrap lists">
      {ld.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
      <div className="ptop"><h1>{title || (hi ? "पेपर" : "Papers")}</h1></div>
      <div style={{ margin: "18px 0" }}><BigSearch lang={l.lang} initial={f.q || ""} /></div>
      <div style={{ marginBottom: 20 }} className="finder-host"><SkyFinder cats={l.cats} lang={l.lang} initial={f} withYear key={JSON.stringify(f)} /></div>
      {popular.length > 0 && <div className="popular"><h2>{hi ? "लोकप्रिय" : "Popular"}</h2><div className="pop-chips">{popular.map((x) => <Link key={`${x.body}${x.program}`} className="yc" title={x.label} href={href({ body: x.body, program: x.program }, 1, P)}>{x.label}</Link>)}</div></div>}
      <div className="rbar"><div className="fchips">{/* the chips above already show the picks: only a typed search gets a chip here, plus one "Clear all" */}
        {chips.filter((c) => c.k === "q").map((c) => <Link key={c.k} className="fchip" href={c.to}>{c.text}<span aria-hidden="true">✕</span></Link>)}
        {chips.length ? <Link className="fclear" href="/papers">{hi ? "सब हटाएँ" : "Clear all"}</Link> : <span>{hi ? "हाल ही में जोड़े गए" : "Recently added"}</span>}</div>{countText && <span className="rcount">{countText}</span>}</div>
      {shownNotes.map((n) => <div className="note" key={n.id}><b>{n.year}:</b> {loc(l.lang, n.note, n.note_hi)}</div>)}
      {items.length ? (
        <>
          <div className="plist">{items.map((p, i) => <Fragment key={p.id}><PaperCard p={p} i={i} lang={l.lang} known={{ body: !!f.body, program: !!f.program }} />
            {p.more ? <Link className="pr-more" href={href({ body: p.body_id, program: p.program_id, subject: p.subject_id, ...(/^main exam$/i.test(p.variant) ? {} : { session: p.variant }) }, 1, P)} prefetch={false}>
              {hi ? `+${p.more} और साल · ${p.body_short || ""} ${loc(l.lang, p.subject, p.subject_hi)}` : `+${p.more} more year${p.more === 1 ? "" : "s"} · ${p.body_short || ""} ${p.subject}`}<span aria-hidden="true">→</span></Link> : null}</Fragment>)}</div>
          {(page > 1 || hasMore) && <nav className="pager" aria-label="Pages">
            {page > 1 && <Link className="btn" href={href(f, page - 1, P)}>← {t.prev}</Link>}
            {hasMore && <Link className="btn btn-primary" href={href(f, page + 1, P)}>{t.next} →</Link>}
          </nav>}
        </>
      ) : <div className="nf">
        {/* like the other empty screens: the sky strip with a drawing (a paper under a magnifying glass, nothing on it) */}
        <div className="sv-none"><div className="info-art" aria-hidden="true">{NOT_FOUND_ART}</div>
          <div className="sv-none-b"><h2>{t.none}</h2><p>{f.q ? (hi ? `“${f.q}” के लिए अभी कुछ नहीं मिला। वर्तनी जाँचें, या कम शब्दों में खोजें।` : `Nothing for “${f.q}” yet. Check the spelling, or try fewer words.`) : t.noneSub}</p>
            {f.q && <Link className="btn btn-primary sv-cta" href="/papers">{hi ? "खोज हटाएँ" : "Clear search"}</Link>}</div></div>
        {near.length > 0 && <div className="near"><p className="near-h">{hi ? "सबसे क़रीबी" : "Closest matches"}</p><div className="near-list">
          {near.map((g) => <Link key={g.id} className="near-a" href={href({ body: g.body_id, program: g.program_id, subject: g.subject_id }, 1, P)} prefetch={false}><b>{loc(l.lang, g.subject, g.subject_hi)}</b><small>{((b, pr) => (pr.toLowerCase() === b.toLowerCase() ? b : `${b} · ${pr}`))(g.body_short || g.body, loc(l.lang, g.program, g.program_hi))}</small></Link>)}
        </div></div>}
</div>}
      {f.subject && l.subject && page === 1 && <QuestionSearch subject={f.subject} name={l.subject} lang={l.lang} />}
      <div style={{ marginTop: 28 }}><RequestPaper lang={l.lang} open={!items.length} pre={{ ...(f.q && !items.length ? requestFromSearch(f.q, l.facets) : {}), ...Object.fromEntries(Object.entries({ body: l.body, course: l.program, semester: f.session, subject: l.subject, year: f.year && String(f.year) }).filter(([, v]) => v)) }} /></div>
    </main>
  );
}
