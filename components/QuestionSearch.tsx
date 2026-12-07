"use client";
// A subject's questions across all its papers (only where papers have been typed out): the ones asked again in other
// years, and a search through them. Search is Orama (github.com/oramasearch/orama, Apache-2.0): words at once, and
// by meaning too once the small model is in (transformers.js, lib/embed) — "kdd steps" finds "knowledge discovery".
// Everything runs on the phone from one cached file per subject (/api/qindex): no database reads.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/Link";
import Anim from "@/components/Anim";
import type { Shard } from "@/lib/questions";
import { DIM, isInstruction, realRepeats, unpackVectors } from "@/lib/questions";
import type { Lang } from "@/lib/i18n";

type Hit = { i: number; score: number };
type DB = { db: unknown; search: (term: string, vec: number[] | null) => Promise<Hit[]> };

async function makeDB(s: Shard): Promise<DB> {
  const { create, insertMultiple, search } = await import("@orama/orama");
  const vec = unpackVectors(s.e);
  const db = create({ schema: { text: "string", i: "number", embedding: `vector[${DIM}]` } as const });
  await insertMultiple(db, s.q.map((q, i) => ({ text: q[3], i, embedding: Array.from(vec.subarray(i * DIM, (i + 1) * DIM)) })).filter((x) => !isInstruction(x.text)));
  return {
    db,
    search: async (term, v) => {
      const r = v
        ? await search(db, { mode: "hybrid", term, vector: { value: v, property: "embedding" }, similarity: 0.45, limit: 20, hybridWeights: { text: 0.4, vector: 0.6 } })
        : await search(db, { term, properties: ["text"], tolerance: 1, limit: 20 });
      return r.hits.map((h) => ({ i: (h.document as { i: number }).i, score: h.score }));
    },
  };
}

export default function QuestionSearch({ subject, name, lang }: { subject: string; name: string; lang: Lang }) {
  const hi = lang === "hi";
  const [shard, setShard] = useState<Shard | null>(null);
  const [q, setQ] = useState(""); const [hits, setHits] = useState<Hit[] | null>(null); const [smart, setSmart] = useState(false);
  const db = useRef<Promise<DB> | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/qindex/${subject}`).then((r) => (r.ok ? r.json() : null)).then((s: Shard | null) => { if (live && s?.q?.length) setShard(s); }).catch(() => {});
    return () => { live = false; };
  }, [subject]);
  useEffect(() => {
    if (!shard || !q.trim()) { setHits(null); return; }
    let live = true; const term = q.trim();
    const t = setTimeout(async () => {
      db.current ??= makeDB(shard);
      const d = await db.current;
      if (live) setHits(await d.search(term, null)); // words first, at once
      const { embed } = await import("@/lib/embed");
      const v = await embed(term).catch(() => null); // then by meaning, when the model is ready
      if (v && live) { setSmart(true); setHits(await d.search(term, v)); }
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [q, shard]);
  const repeats = useMemo(() => (shard ? realRepeats(shard) : []).slice(0, 8).map((g) => {
    const years = [...new Set(g.map((i) => shard!.papers[shard!.q[i][0]][1]))].sort();
    const newest = g.reduce((a, i) => (shard!.papers[shard!.q[i][0]][1] > shard!.papers[shard!.q[a][0]][1] ? i : a), g[0]);
    return { i: newest, years };
  }), [shard]);
  if (!shard) return null;

  const href = (i: number) => { const r = shard.q[i]; return `/paper/${shard.papers[r[0]][0]}${r[1] ? `#q${r[1]}` : ""}`; }; // no anchor: the paper has no typed-out version
  const meta = (i: number) => { const r = shard.q[i], p = shard.papers[r[0]]; return `${p[1]}${/^main exam$/i.test(p[2]) ? "" : ` · ${p[2]}`} · Q${r[2]}${r[4] ? ` · ${r[4]} ${hi ? "अंक" : "marks"}` : ""}`; };
  return (
    <section className="qs">
      <h2>{hi ? "प्रश्न" : "Questions"}</h2>
      <form role="search" className="qs-box" onSubmit={(e) => e.preventDefault()}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={hi ? `${name} के प्रश्न खोजें` : `Search ${name} questions`} aria-label={hi ? "प्रश्न खोजें" : "Search questions"} />
      </form>
      {hits ? (
        hits.length ? <ul className="qs-list">{hits.map((h) => <li key={h.i}><Link href={href(h.i)} prefetch={false}><span>{shard.q[h.i][3]}</span><small>{meta(h.i)}</small></Link></li>)}</ul>
          : <p className="qs-none"><Anim name="search" size={110} />{hi ? "कोई प्रश्न नहीं मिला" : "No questions found"}</p>
      ) : repeats.length > 0 && (
        <>
          <h3>{hi ? "एक से ज़्यादा बार पूछे गए" : "Asked more than once"}</h3>
          <ul className="qs-list">{repeats.map((r) => <li key={r.i}><Link href={href(r.i)} prefetch={false}><span>{shard.q[r.i][3]}</span><small>{r.years.map((y) => <b key={y}>{y}</b>)}</small></Link></li>)}</ul>
        </>
      )}
      {hits && smart && <p className="qs-foot">{hi ? "शब्दों और अर्थ, दोनों से" : "Matched by words and meaning"}</p>}
    </section>
  );
}
