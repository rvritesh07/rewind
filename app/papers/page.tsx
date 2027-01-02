import type { Metadata } from "next";
import { ldJson } from "@/lib/ld";
import { Fragment } from "react";
import Link from "@/components/Link";
import { permanentRedirect, redirect } from "next/navigation";
import RequestPaper from "@/components/RequestPaper";
import { wantedFor } from "@/lib/wanted";
import QuestionSearch from "@/components/QuestionSearch";
import BodyMark from "@/components/BodyMark";
import SkyFinder from "@/components/sky/SkyFinder";
import { CAT_KEY, ICON } from "@/lib/catIcons";
import PaperCard from "@/components/PaperCard";
import { BigSearch } from "@/components/ClientBits";
import { getCategories, getFacetsPacked, getNotes, searchPapers } from "@/lib/data";
import { unpackFacets } from "@/lib/facetPack";
import { KNOWN_EXAMS } from "@/lib/searchWords";
import { requestFromSearch } from "@/lib/paperSearch";
import { getLang } from "@/lib/lang";
import { DICT } from "@/lib/i18n";
import { bodyLabel, fullAndShort, loc, paperTitle, parseFilters as parse, shortOf } from "@/lib/util";
import { SITE } from "@/lib/site";
import Doodle from "@/components/Doodle";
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
  // a list with its own clean address points there, each page of it to itself (page 2 holds other papers than page 1); the
  // four category pages, linked from every page, count too. Searches and other filter mixes stay out of the index (links still followed)
  const page = Math.max(1, Number(one(searchParams.page)) || 1), picks = Object.entries(f).filter(([, v]) => v).map(([k]) => k).join();
  const canon = clean(listPaths(l.facets), withBody(l.facets, f), page) || (!picks || (picks === "category" && l.category && page === 1) ? href(f, page) : undefined);
  const full = !f.q && l.short && l.full ? [l.full, l.program, f.session, l.subject, f.year].filter(Boolean).join(" ") : name;
  const description = f.q ? undefined : describe(full || "previous year", matchOf(l.facets, f), f);
  return { title: name ? `${name} Previous Year Question Papers PDF${!f.q && l.short ? ` – ${l.full?.replace(/ \([^)]*\)$/, "")}` : ""}` : "All Previous Year Question Papers",
    ...(description ? { description } : {}), ...(canon ? { alternates: { canonical: canon } } : { robots: { index: false, follow: true } }) };
}

// a card that leads one step on: an icon on yellow, a name, a line under it, and a foot line with an arrow
const ARROW = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
const quoted = (ws: string[]) => ws.map((w) => `“${w}”`).join(", ");
const DOC = "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4";
function Tile({ href, icon, mark, title, text, foot }: { href: string; icon: string; mark?: React.ReactNode; title: string; text?: string; foot?: string }) {
  return (
    <Link className="rw-card rw-tile" href={href}>
      {mark ? <span className="ic bm">{mark}</span> : <span className="ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg></span>}
      <h3>{title}</h3>{text && <p>{text}</p>}
      <span className="foot-row"><span>{foot}</span>{ARROW}</span>
    </Link>);
}

export default async function PapersPage(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  const f = parse(searchParams);
  const page = Math.max(1, Number(one(searchParams.page)) || 1);
  const pasted = /\/paper\/([0-9a-f-]{36})/i.exec(f.q || ""); if (pasted) redirect(`/paper/${pasted[1]}`); // a paper's link pasted into the search box
  // the old address of a board / course / subject list moves for good to its readable one (search engines follow)
  const facets = unpackFacets(await getFacetsPacked()); const P = listPaths(facets);
  if (!one(searchParams._clean)) { const c = clean(P, withBody(facets, f), page); if (c) permanentRedirect(c); }
  const [{ items, hasMore, total: found, missed = [], fixed = [] }, l] = await Promise.all([searchPapers(f, page), labels(f)]);
  const t = DICT[l.lang];
  const notes = l.bodyId ? await getNotes(l.bodyId) : [];
  const shownNotes = notes.filter((n) => !f.year || n.year === f.year);
  const hi = l.lang === "hi";
  // how many papers match (exact for finder picks, from the catalog; for a text search, what this page found)
  const matching = matchOf(l.facets, f);
  const total = f.q ? null : matching.reduce((a, x) => a + x.n, 0);
  // the finder's last step led to exactly one paper: open it instead of a list of one (the redirect replaces this
  // address, so Back returns to where the search started)
  if (one(searchParams.open1) === "1" && items.length === 1 && !hasMore && page === 1) redirect(`/paper/${items[0].id}`);
  const exam = f.q && !items.length ? missed.find((w) => KNOWN_EXAMS.has(w))?.toUpperCase() : undefined; // one we know of but have no papers for
  const nFound = found ?? items.length;const plus = found === undefined && hasMore ? "+" : "";
  const countText = f.q ? (items.length ? (hi ? `${nFound.toLocaleString("en-IN")}${plus} पेपर मिले` : `${nFound.toLocaleString("en-IN")}${plus} paper${nFound === 1 && !plus ? "" : "s"} found`) : "")
    : total ? (hi ? `${total.toLocaleString("en-IN")} पेपर` : `${total.toLocaleString("en-IN")} paper${total === 1 ? "" : "s"}`) : "";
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

  // what this list is: everything, a category, a board, a class / course, or papers (a subject, year, session or search)
  const view = f.q || f.subject || f.year || f.session ? "papers" : f.program ? "program" : f.body ? "body" : f.category ? "category" : "all";
  const sum = (rows: Facet[]) => rows.reduce((a, x) => a + x.n, 0);
  const years = (rows: Facet[]) => { const y = rows.map((x) => x.year).filter(Boolean); if (!y.length) return ""; const a = Math.min(...y), b = Math.max(...y); return a === b ? String(a) : `${a}–${b}`; };
  const group = <K,>(rows: Facet[], key: (x: Facet) => K) => { const m = new Map<K, Facet[]>(); for (const x of rows) { const k = key(x); const g = m.get(k); if (g) g.push(x); else m.set(k, [x]); } return [...m.entries()]; };
  const nP = (n: number) => (hi ? `${n.toLocaleString("en-IN")} पेपर` : `${n.toLocaleString("en-IN")} paper${n === 1 ? "" : "s"}`);
  const catOf = (id: string) => l.cats.find((c) => c.id === id);
  // a category's boards / universities / exams, biggest first, as tiles
  const bodyTiles = (cid: string, max = 99) => {
    const rows = group(l.facets.filter((x) => x.category_id === cid), (x) => x.body_id).map(([id, rs]) => ({ id, rs, n: sum(rs) })).sort((a, b) => b.n - a.n).slice(0, max);
    const c = catOf(cid); const icon = ICON[CAT_KEY(cid, c?.name || "")];
    return <div className="rw-grid-3">{rows.map(({ id, rs, n }) => {
      const x = rs[0]; const progs = group(rs, (r) => r.program_id).map(([, g]) => loc(l.lang, g[0].program, g[0].program_hi));
      const full = bodyLabel(l.lang, x), short = x.body_short || full;
      return <Tile key={id} href={P.path({ body: id }) || href({ body: id })} icon={icon} mark={<BodyMark short={x.body_short} full={x.body} />} title={short} text={full !== short ? full : progs.filter((p) => p !== short).slice(0, 3).join(", ") || nP(n)} foot={`${nP(n)} · ${years(rs)}`} />;
    })}</div>;
  };
  const kindWord = (cid?: string) => { const k = CAT_KEY(cid || "", catOf(cid || "")?.name || ""); return k === "university" ? (hi ? "यूनिवर्सिटी" : "university") : k === "school" ? (hi ? "बोर्ड" : "board") : (hi ? "परीक्षा" : "exam"); };
  const inBody = view === "body" || view === "program" ? l.facets.filter((x) => x.body_id === l.bodyId) : [];
  const progs = group(inBody, (x) => x.program_id).map(([id, rs]) => ({ id, rs, n: sum(rs) })).sort((a, b) => a.rs[0].program.localeCompare(b.rs[0].program, undefined, { numeric: true }));
  // a board with one class / course goes straight to its subjects
  const progId = f.program || (view === "body" && progs.length === 1 ? progs[0].id : undefined);
  const inProg = progId ? inBody.filter((x) => x.program_id === progId) : [];
  const SEM = /^semester\s*\d+/i;
  const semGroups = inProg.some((x) => SEM.test(x.variant || "")) ? group(inProg, (x) => (SEM.test(x.variant || "") ? x.variant! : (hi ? "अन्य" : "Other"))).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })) : [["", inProg] as [string, Facet[]]];
  const subjTiles = (rows: Facet[]) => <div className="rw-grid-3">{group(rows, (x) => x.subject_id).map(([id, rs]) => ({ id, rs, n: sum(rs) })).sort((a, b) => b.n - a.n).map(({ id, rs, n }) =>
    <Tile key={id} href={P.path({ body: l.bodyId, program: progId, subject: id }) || href({ body: l.bodyId, program: progId, subject: id })} icon={DOC} title={loc(l.lang, rs[0].subject, rs[0].subject_hi)} text={`${nP(n)} · ${years(rs)}`} />)}</div>;
  const others = f.subject && f.program ? group(l.facets.filter((x) => x.body_id === l.bodyId && x.program_id === f.program && x.subject_id !== f.subject), (x) => x.subject_id).slice(0, 24) : [];
  const lede = view === "all" ? (hi ? "पहले श्रेणी चुनें, फिर बोर्ड, क्लास और विषय।" : "Pick a category, then your board, class and subject.")
    : view === "category" ? (hi ? `${nP(total || 0)}। कोई ${kindWord(f.category)} चुनें और उसकी क्लास, विषय और साल देखें।` : `${nP(total || 0)}. Pick a ${kindWord(f.category)} to see its classes, subjects and years.`)
    : f.q ? countText || (hi ? "इससे मेल खाता कोई पेपर अभी नहीं है।" : "No papers match that yet.")
    : total ? (hi ? `${years(matching)} के ${nP(total)}। खोलकर पढ़ें या PDF डाउनलोड करें।` : `${nP(total)} from ${years(matching)}. Open one to read it or download the PDF.`) : "";

  return (
    <main className="wrap rw-list">
      {ld.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />}
      <div className="rw-head">
        <div><h1>{view === "all" ? (hi ? "सभी प्रश्न पत्र" : "All question papers") : view === "category" ? (hi ? `${l.category} के पेपर` : `${l.category} papers`) : f.q ? (hi ? `“${f.q}” के पेपर` : `Papers for “${f.q}”`) : `${title} ${hi ? "के पेपर" : "papers"}`}</h1>{lede && <p>{lede}</p>}</div>
        <div className="rw-mini"><BigSearch lang={l.lang} initial={f.q || ""} /></div>
      </div>

      {(view === "all" || view === "category") && <>
        <nav className="rw-chips" aria-label={hi ? "श्रेणियाँ" : "Categories"}>
          <Link className="rw-chip" href="/papers" aria-current={view === "all" ? "page" : undefined}>{hi ? "सभी" : "All"}</Link>
          {l.cats.filter((c) => l.facets.some((x) => x.category_id === c.id)).map((c) => <Link key={c.id} className="rw-chip" href={`/papers?category=${c.id}`} aria-current={f.category === c.id ? "page" : undefined}>{loc(l.lang, c.name, c.name_hi)} <span className="n">{sum(l.facets.filter((x) => x.category_id === c.id)).toLocaleString("en-IN")}</span></Link>)}
        </nav>
        {view === "category" ? bodyTiles(f.category!) : l.cats.filter((c) => l.facets.some((x) => x.category_id === c.id)).map((c) => (
          <section key={c.id} className="rw-group">
            <div className="rw-row-head"><h2>{loc(l.lang, c.name, c.name_hi)}</h2><Link className="rw-link" href={`/papers?category=${c.id}`}>{hi ? "सभी देखें" : `See all ${loc(l.lang, c.name, c.name_hi).toLowerCase()}`}</Link></div>
            {bodyTiles(c.id, 6)}
          </section>))}
      </>}

      {view !== "all" && view !== "category" && <div className="finder-host rw-scope"><SkyFinder cats={l.cats} lang={l.lang} initial={f} withYear closed key={JSON.stringify(f)} /></div>}

      {view === "body" && !progId && <section className="rw-group">{progs.length > 0 && <h2 className="rw-h-sm">{hi ? "क्लास / कोर्स" : "Classes and courses"}</h2>}
        <div className="rw-grid-3">{progs.map(({ id, rs, n }) => <Tile key={id} href={P.path({ body: l.bodyId, program: id }) || href({ body: l.bodyId, program: id })} icon={ICON[CAT_KEY(rs[0].category_id, catOf(rs[0].category_id)?.name || "")]}
          title={loc(l.lang, rs[0].program, rs[0].program_hi)} text={hi ? `${new Set(rs.map((x) => x.subject_id)).size} विषय · ${years(rs)}` : `${new Set(rs.map((x) => x.subject_id)).size} subjects · ${years(rs)}`} foot={nP(n)} />)}</div></section>}
      {progId && view !== "papers" && semGroups.map(([sem, rows]) => <section key={sem || "all"} className="rw-group">{(sem || semGroups.length === 1) && <h2 className="rw-h-sm">{sem || (hi ? "विषय" : "Subjects")}</h2>}{subjTiles(rows)}</section>)}

      {shownNotes.map((n) => <div className="note" key={n.id}><b>{n.year}:</b> {loc(l.lang, n.note, n.note_hi)}</div>)}
      {items.length > 0 && view !== "papers" && <div className="rw-row-head"><h2>{hi ? "हाल ही में जोड़े गए" : "Recently added"}</h2>{countText && <span className="rw-muted">{countText}</span>}</div>}
      {items.length > 0 && view === "papers" && <div className="rw-filters">{chips.filter((c) => c.k === "q").map((c) => <Link key={c.k} className="rw-chip on" href={c.to}>{c.text}<span aria-hidden="true">✕</span></Link>)}
        {countText && !f.q && <span className="rw-muted">{countText}</span>}</div>}
      {f.q && items.length > 0 && (missed.length > 0 || fixed.length > 0) && <div className="note" role="status">
        {missed.length > 0 ? (hi ? `${quoted(missed)} के लिए अभी पेपर नहीं है। ये सबसे मिलते-जुलते पेपर हैं।` : `Nothing for ${quoted(missed)} yet. These are the closest papers we have.`)
          : hi ? `${quoted(fixed.map((x) => x[1]))} के नतीजे (आपने ${quoted(fixed.map((x) => x[0]))} लिखा था)।` : `Showing results for ${quoted(fixed.map((x) => x[1]))}. You typed ${quoted(fixed.map((x) => x[0]))}.`}</div>}
      {items.length ? (
        <>
          <div className="pgrid">{items.map((p, i) => <Fragment key={p.id}><PaperCard p={p} i={i} lang={l.lang} known={{ body: !!f.body, program: !!f.program, subject: !!f.subject }} />
            {p.more ? <Link className="pc-more" href={href({ body: p.body_id, program: p.program_id, subject: p.subject_id, ...(/^main exam$/i.test(p.variant) ? {} : { session: p.variant }) }, 1, P)} prefetch={false}>
              <b>{hi ? `+${p.more} और साल` : `+${p.more} more year${p.more === 1 ? "" : "s"}`}</b><span>{p.body_short || ""} {loc(l.lang, p.subject, p.subject_hi)}</span><span aria-hidden="true">→</span></Link> : null}</Fragment>)}</div>
          {(page > 1 || hasMore) && <nav className="rw-pager" aria-label="Pages">
            {page > 1 && <Link className="rw-btn line" href={href(f, page - 1, P)}>← {t.prev}</Link>}
            {hasMore && <Link className="rw-btn ink" href={href(f, page + 1, P)}>{t.next} →</Link>}
          </nav>}
        </>
      ) : <>
        <div className="rw-empty"><Doodle d="seek" /><h2>{exam ? (hi ? `${exam} के पेपर अभी नहीं हैं` : `No ${exam} papers yet`) : t.none}</h2><p>{exam ? (hi ? "नीचे बताएँ कौन-सा चाहिए, हम ढूँढेंगे।" : "Tell us which one you need below, and we'll look for it.") : f.q ? (hi ? `“${f.q}” के लिए अभी कुछ नहीं मिला। वर्तनी जाँचें, या कम शब्दों में खोजें।` : `Nothing for “${f.q}” yet. Check the spelling, or try fewer words.`) : (hi ? "दूसरा साल या विषय चुनें, या नीचे पेपर रिक्वेस्ट करें।" : "Try another year or subject, or request the paper below.")}</p>
          {/* others are waiting for this one too: asking again adds to their count instead of starting a new request */}
          {f.q ? await (async () => { const n = await wantedFor(f.q!); return n > 0
            ? <p className="rw-asked">{hi ? `${n} और स्टूडेंट्स ने भी यही माँगा है।` : `${n} other student${n === 1 ? " has" : "s have"} asked for this too.`}</p>
            : null; })() : null}
          {f.q && <Link className="rw-btn line" href="/papers">{hi ? "खोज हटाएँ" : "Clear search"}</Link>}</div>
      </>}
      {others.length > 0 && <section className="rw-group rw-others"><h2 className="rw-h-sm">{hi ? `${l.program} के दूसरे विषय` : `Other ${l.short || ""} ${l.program} subjects`.replace(/\s+/g, " ")}</h2>
        <div className="rw-chips">{others.map(([id, rs]) => <Link key={id} className="rw-chip" href={P.path({ body: l.bodyId, program: f.program, subject: id }) || href({ body: l.bodyId, program: f.program, subject: id })}>{loc(l.lang, rs[0].subject, rs[0].subject_hi)}</Link>)}</div></section>}
      {f.subject && l.subject && page === 1 && <QuestionSearch subject={f.subject} name={l.subject} lang={l.lang} />}
      <div className="rw-list-req"><RequestPaper lang={l.lang} band={items.length > 0} doodle open={!items.length} pre={{ ...(f.q && (!items.length || missed.length) ? requestFromSearch(f.q, l.facets) : {}), ...Object.fromEntries(Object.entries({ body: l.body, course: l.program, semester: f.session, subject: l.subject, year: f.year && String(f.year) }).filter(([, v]) => v)) }} /></div>
    </main>
  );
}
