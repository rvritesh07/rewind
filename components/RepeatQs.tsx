"use client";
// On a paper's page: the questions of this subject asked in more than one year (lib/repeatPick), from the same cached
// question file as the subject's question search (/api/qindex: no database reads). With too few years, it says so.
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import type { Shard } from "@/lib/questions";
import { pickRepeats } from "@/lib/repeatPick";

export default function RepeatQs({ subject, paper, years, hi }: { subject: string; paper: string; years: number[]; hi: boolean }) {
  const [shard, setShard] = useState<Shard | null | undefined>(undefined); const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/qindex/${subject}?v=2`).then((r) => (r.ok ? r.json() : null)).then((s: Shard | null) => { if (live) setShard(s?.q?.length ? s : null); }).catch(() => live && setShard(null));
    return () => { live = false; };
  }, [subject]);
  if (shard === undefined) return null;
  const r = pickRepeats(shard, paper, hi);
  const head = <h2 className="rw-h-sm">{hi ? "बार-बार आने वाले सवाल" : "Questions that keep coming back"}</h2>;
  if (r.kind === "few") {
    // three different dead ends, and saying which one it is keeps the page honest: the years were compared and nothing
    // came back; the papers are here but haven't been read question by question; or there is only one year to compare.
    const n = years.length, list = years.join(", ");
    const why = r.years.length >= 2
      ? (hi ? `${r.years[0]}–${r.years[r.years.length - 1]} के पेपर मिलाकर देखे गए — अभी तक कोई सवाल एक से ज़्यादा साल में नहीं मिला।` : `We compared the ${r.years[0]}–${r.years[r.years.length - 1]} papers and no question has come back in more than one year yet.`)
      : n >= 2
        ? (hi ? `इस विषय के पेपर (${list}) अभी सवाल-दर-सवाल पढ़े नहीं गए हैं। पढ़े जाते ही बार-बार पूछे गए सवाल यहाँ दिखेंगे।` : `This subject's papers (${list}) haven't been read question by question yet. The questions asked again and again will show here once they are.`)
        : (hi ? `अभी इस पेपर का ${n} साल है${list ? ` (${list})` : ""}। दो या ज़्यादा साल होने पर बार-बार पूछे गए सवाल यहाँ दिखेंगे।` : `We have ${n} ${n === 1 ? "year" : "years"} of this paper so far${list ? ` (${list})` : ""}. With two or more, the questions asked again and again show here.`);
    return <section className="rpq rpq-few">{head}<p>{why}</p></section>;
  }
  const pair = r.years.length === 2, shown = all ? r.items : r.items.slice(0, 6);
  return (
    <section className="rpq">{head}
      <p className="rpq-sub">{pair
        ? (hi ? `सिर्फ़ ${r.years[0]} और ${r.years[1]} के पेपरों से। और साल जुड़ने पर यह सूची और पक्की होगी।` : `From the ${r.years[0]} and ${r.years[1]} papers only. More years will make this list surer.`)
        : (hi ? `${r.years[0]}–${r.years[r.years.length - 1]} के पेपरों में एक से ज़्यादा साल पूछे गए` : `Asked in more than one year, across the ${r.years[0]}–${r.years[r.years.length - 1]} papers`)}</p>
      <ul className="qs-list">{shown.map((x) => (
        <li key={x.href + x.t}><Link href={x.href} prefetch={false}><span>{x.t}</span><small>{x.years.map((y) => <b key={y}>{y}</b>)}</small></Link></li>))}</ul>
      {shown.length < r.items.length && <button type="button" className="btn ghost sm rpq-all" onClick={() => setAll(true)}>{hi ? `सभी ${r.items.length} देखें` : `Show all ${r.items.length}`}</button>}
    </section>);
}
