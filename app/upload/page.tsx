import SmartUpload from "@/components/SmartUpload";
import Wanted from "@/components/Wanted";
import { cookies } from "next/headers";
import Link from "@/components/Link";
import { getLang } from "@/lib/lang";
import { getLeaderboard } from "@/lib/leaderboardServer";
export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/upload" }, title: "Upload a paper", description: "Share a past question paper. We file it under the right board, subject and year, with your name on it." };

// The upload page: the form and the pages in one card, beside what happens next and a few rules (below it on phones).
// This week's Paper Hero sits by the heading.
export default async function UploadPage() {
  const lang = await getLang(); const hi = lang === "hi"; const lead = (await getLeaderboard("week", 1))[0];
  const steps = [
    [hi ? "आप अपलोड करें" : "You upload", hi ? "फ़ोटो या PDF, एक पेपर के सारे पेज" : "Photos or a PDF, all pages of one paper"],
    [hi ? "हम फ़ाइल करें" : "We file it", hi ? "सही बोर्ड, विषय और साल में" : "Under the right board, subject and year"],
    [hi ? "जूनियर्स पढ़ें" : "Juniors read", hi ? "मुफ़्त, आपके नाम के साथ" : "Free to read, with your name on it"],
  ] as const;
  const rules = hi
    ? ["सिर्फ़ प्रश्न पत्र, नोट्स या आंसर की नहीं", "धुंधली फ़ोटो भी चलेगी", "हर मंज़ूर पेपर लीडरबोर्ड पर एक पॉइंट"]
    : ["Question papers only, no notes or answer keys", "Blurry photos are fine", "Every approved paper is a point on the leaderboard"];
  const tick = <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5 9-10" /></svg>;
  return (
    <main className="wrap rw-page upx">
      <header className="rw-ph upz-head">
        <div><h1>{hi ? "पेपर अपलोड करें" : "Upload a paper"}</h1>
          <p>{hi ? "पुराना पेपर शेयर करें। हम उसे बोर्ड, विषय और साल में रखते हैं, आपके नाम के साथ।" : "Share a past paper. We file it by board, subject and year, and credit you."}</p></div>
        <Link className="upz-hero" href="/leaderboard">
          <span className="upz-hero-ic" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5L3 8z" /></svg></span>
          <span><small>{hi ? "इस हफ़्ते के पेपर हीरो" : "This week's Paper Hero"}</small>
            <b>{lead ? `${lead.name} · ${lead.papers} ${hi ? "पेपर" : lead.papers === 1 ? "paper" : "papers"}` : (hi ? "अभी खाली, आप बनें" : "Open, it could be you")}</b></span>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
        </Link>
      </header>
      <div className="upz">
        <section className="rw-card upz-main"><SmartUpload signedIn={!!(await cookies()).get("rw_me")?.value} /></section>
        <aside className="upz-side">
          <Wanted lang={lang} />
          <div className="rw-card upz-next"><h2>{hi ? "अपलोड के बाद" : "What happens next"}</h2>
            <ol>{steps.map(([b, sub], i) => <li key={i}><span className="n">{i + 1}</span><b>{b}</b><small>{sub}</small></li>)}</ol></div>
          <div className="rw-card upz-rules"><h2>{hi ? "ध्यान रखें" : "Good to know"}</h2>
            <ul>{rules.map((r) => <li key={r}><span aria-hidden>{tick}</span>{r}</li>)}</ul></div>
        </aside>
      </div>
    </main>
  );
}
