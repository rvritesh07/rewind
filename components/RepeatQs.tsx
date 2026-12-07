"use client";
// On a paper's page: the questions of this subject asked in more than one year (lib/repeatPick), from the same cached
// question file as the subject's question search (/api/qindex: no database reads). With too few years, it says so.
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import type { Shard } from "@/lib/questions";
import { pickRepeats } from "@/lib/repeatPick";

export default function RepeatQs({ subject, paper, years, hi }: { subject: string; paper: string; years: number[]; hi: boolean }) {
  const [shard, setShard] = useState<Shard | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetch(`/api/qindex/${subject}`).then((r) => (r.ok ? r.json() : null)).then((s: Shard | null) => { if (live) setShard(s?.q?.length ? s : null); }).catch(() => live && setShard(null));
    return () => { live = false; };
  }, [subject]);
  if (shard === undefined) return null;
  const r = pickRepeats(shard, paper);
  const head = <h2 className="rw-h-sm">{hi ? "बार-बार आने वाले सवाल" : "Questions that keep coming back"}</h2>;
  if (r.kind === "few") {
    const n = years.length, list = years.join(", ");
    return (
      <section className="rpq rpq-few">{head}
        <p>{n >= 3
          ? (hi ? "इस विषय के पेपर अभी सवाल-दर-सवाल पढ़े नहीं गए हैं। पढ़े जाते ही बार-बार पूछे गए सवाल यहाँ दिखेंगे।" : "This subject's papers haven't been read question by question yet. The questions asked again and again will show here once they are.")
          : (hi ? `अभी इस पेपर के ${n} साल हैं (${list})। तीन या ज़्यादा साल होने पर बार-बार पूछे गए सवाल यहाँ दिखेंगे।` : `We have ${n} ${n === 1 ? "year" : "years"} of this paper so far (${list}). With three or more, the questions asked again and again show here.`)}</p>
      </section>);
  }
  const href = (i: number) => { const q = shard!.q[i]; return `/paper/${shard!.papers[q[0]][0]}${q[1] ? `#q${q[1]}` : ""}`; };
  return (
    <section className="rpq">{head}
      <p className="rpq-sub">{r.kind === "pair"
        ? (hi ? `सिर्फ़ ${r.years[0]} और ${r.years[1]} के पेपरों से। और साल जुड़ने पर यह सूची और पक्की होगी।` : `From the ${r.years[0]} and ${r.years[1]} papers only. More years will make this list surer.`)
        : (hi ? `${r.years[0]}–${r.years[r.years.length - 1]} के पेपरों में एक से ज़्यादा साल पूछे गए` : `Asked in more than one year, across the ${r.years[0]}–${r.years[r.years.length - 1]} papers`)}</p>
      <ul className="qs-list">{r.items.map((x) => (
        <li key={x.i}><Link href={href(x.i)} prefetch={false}><span>{shard!.q[x.i][3]}</span><small>{x.years.map((y) => <b key={y}>{y}</b>)}</small></Link></li>))}</ul>
    </section>);
}
