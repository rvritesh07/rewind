import SmartUpload from "@/components/SmartUpload";
import Doodle from "@/components/Doodle";
import Hero, { Tiles, type Tile } from "@/components/Hero";
import Scene from "@/components/Scene";
import Wanted from "@/components/Wanted";
import { cookies } from "next/headers";
import Link from "@/components/Link";
import { getLang } from "@/lib/lang";
import { getLeaderboard } from "@/lib/leaderboardServer";
export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/upload" }, title: "Upload a paper", description: "Share a past question paper. We file it under the right board, subject and year, with your name on it." };

// The upload page: the form and the pages in one card, beside what happens next and a few rules (below it on phones).
// This month's Paper Hero sits in the heading.
export default async function UploadPage() {
  const lang = await getLang(); const hi = lang === "hi"; const lead = (await getLeaderboard("month", 3))[0];
  const steps: Tile[] = [
    { art: <Doodle d="plane" size={80} />, t: hi ? "आप अपलोड करें" : "You upload", s: hi ? "फ़ोटो या PDF, एक पेपर के सारे पेज" : "Photos or a PDF, all pages of one paper" },
    { art: <Scene d="cabinet" size={80} later />, t: hi ? "हम फ़ाइल करें" : "We file it", s: hi ? "सही बोर्ड, विषय और साल में" : "Under the right board, subject and year" },
    { art: <Scene d="juniors" size={80} later />, t: hi ? "जूनियर्स पढ़ें" : "Juniors read", s: hi ? "मुफ़्त, आपके नाम के साथ" : "Free to read, with your name on it" },
  ];
  const rules = hi
    ? ["सिर्फ़ प्रश्न पत्र, नोट्स या आंसर की नहीं", "धुंधली फ़ोटो भी चलेगी", "हर मंज़ूर पेपर लीडरबोर्ड पर एक पॉइंट"]
    : ["Question papers only, no notes or answer keys", "Blurry photos are fine", "Every approved paper is a point on the leaderboard"];
  const tick = <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5 9-10" /></svg>;
  return (
    <main className="wrap rw-page upx">
      <Hero title={hi ? "पेपर अपलोड करें" : "Upload a paper"} art={<Scene d="snap" size={210} />}
        lead={hi ? "आपका पुराना पेपर, अगले बैच के काम का।" : "Your old paper helps next year's batch."}>
        <Link className="hx-pill" href="/leaderboard">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5L3 8z" /></svg>
          {lead ? `${hi ? "इस महीने के हीरो" : "This month's hero"}: ${lead.name}, ${lead.papers} ${hi ? "पेपर" : lead.papers === 1 ? "paper" : "papers"}` : hi ? "इस महीने का हीरो अभी कोई नहीं। आप बनें" : "No Paper Hero yet this month. Be the first"}
        </Link>
      </Hero>
      <div className="upz">
        <section className="rw-card upz-main"><SmartUpload signedIn={!!(await cookies()).get("rw_me")?.value} /></section>
        <aside className="upz-side">
          <Wanted lang={lang} />
          <Tiles row label={hi ? "अपलोड के बाद" : "What happens next"} items={steps} />
          <div className="rw-card upz-rules"><h2>{hi ? "ध्यान रखें" : "Good to know"}</h2>
            <ul>{rules.map((r) => <li key={r}><span aria-hidden>{tick}</span>{r}</li>)}</ul></div>
        </aside>
      </div>
    </main>
  );
}
