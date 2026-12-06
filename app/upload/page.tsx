import SmartUpload from "@/components/SmartUpload";
import { cookies } from "next/headers";
import Link from "@/components/Link";
import { getLang } from "@/lib/lang";
import { getLeaderboard } from "@/lib/leaderboardServer";
export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/upload" }, title: "Upload a paper", description: "Share a past question paper. We file it under the right board, subject and year, with your name on it." };

// The upload page: the upload box beside what happens next (below it on phones), then this week's Paper Hero.
export default async function UploadPage() {
  const lang = await getLang(); const hi = lang === "hi"; const lead = (await getLeaderboard("week", 1))[0];
  // what happens to an upload, as three numbered steps beside the upload box
  const steps = [
    [hi ? "आप अपलोड करें" : "You upload", hi ? "फ़ोटो या PDF" : "Photos or a PDF"],
    [hi ? "हम फ़ाइल करें" : "We file it", hi ? "सही बोर्ड, विषय और साल में" : "Right board, subject and year"],
    [hi ? "जूनियर्स पढ़ें" : "Juniors read", hi ? "पढ़ना मुफ़्त, आपके नाम के साथ" : "Free to read, with your name on it"],
  ] as const;
  return (
    <main className="wrap rw-page upx">
      <nav className="rw-crumbs" aria-label="Breadcrumb"><Link href="/">{hi ? "होम" : "Home"}</Link><span className="sep" aria-hidden="true">/</span><span aria-current="page">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</span></nav>
      <header className="rw-ph">
        <div><h1>{hi ? "पेपर अपलोड करें" : "Upload a paper"}</h1>
          <p>{hi ? "पुराना पेपर शेयर करें। हम उसे बोर्ड, विषय और साल में रखते हैं, आपके नाम के साथ।" : "Share a past paper. We file it by board, subject and year, and credit you."}</p></div>
      </header>
      <div className="rw-card rw-up">
        <div className="upx-box"><SmartUpload signedIn={!!(await cookies()).get("rw_me")?.value} /></div>
        <ol className="rw-up-steps" aria-label={hi ? "अपलोड के बाद" : "After you upload"}>
          {steps.map(([b, sub], i) => <li key={i}><span className="n">{i + 1}</span><b>{b}</b><small>{sub}</small></li>)}
        </ol>
      </div>
      <Link className="rw-card rw-up-hero" href="/leaderboard">
        <span><b>{lead ? (hi ? `${lead.name} इस हफ़्ते के पेपर हीरो` : `${lead.name} is this week's Paper Hero`) : (hi ? "इस हफ़्ते के पहले पेपर हीरो बनें" : "Be this week's first Paper Hero")}</b>
          <small>{lead ? (hi ? `${lead.papers} पेपर · लीडरबोर्ड देखें` : `${lead.papers} ${lead.papers === 1 ? "paper" : "papers"} shared · See the leaderboard`) : (hi ? "इस हफ़्ते अभी कोई अपलोड नहीं हुआ · लीडरबोर्ड देखें" : "No uploads yet this week · See the leaderboard")}</small></span>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
      </Link>
    </main>
  );
}
