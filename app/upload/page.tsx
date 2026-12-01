import SmartUpload from "@/components/SmartUpload";
import { cookies } from "next/headers";
import Link from "@/components/Link";
import { getLang } from "@/lib/lang";
import { getLeaderboard } from "@/lib/leaderboardServer";
export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/upload" }, title: "Upload a paper", description: "Share a past question paper. We file it under the right board, subject and year, with your name on it." };

// The upload page: the upload box first; beside it (below on phones) what happens next and this week's Paper Hero.
export default async function UploadPage() {
  const lang = await getLang(); const hi = lang === "hi"; const lead = (await getLeaderboard("week", 1))[0];
  // what happens to an upload, as three small steps in a row (icons soft black, one or two words each)
  const I = (d: string) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
  const steps = [
    [I("M12 16V4m0 0-4 4m4-4 4 4M5 20h14"), hi ? "आप अपलोड करें" : "You upload"],
    [I("M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"), hi ? "हम फ़ाइल करें" : "We file it"],
    [I("M12 6.5C10.5 5 8 4.5 4 4.5v13c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-13c-4 0-6.5.5-8 2Zm0 0v13"), hi ? "जूनियर्स पढ़ें" : "Juniors read"],
  ] as const;
  return (
    <main className="wrap upx">
      <header className="upx-head">
        <h1>{hi ? "पेपर अपलोड करें" : "Upload a paper"}</h1>
        <p>{hi ? "पुराना पेपर शेयर करें। हम उसे बोर्ड, विषय और साल में रखते हैं, आपके नाम के साथ।" : "Share a past paper. We file it by board, subject and year, and credit you."}</p>
      </header>
      <div className="upx-box"><SmartUpload signedIn={!!(await cookies()).get("rw_me")?.value} /></div>
      <aside className="upx-side">
        <section className="upx-how" aria-label={hi ? "अपलोड के बाद" : "After you upload"}>
          <ol>{steps.map(([ico, t], i) => <li key={i}><span className="upx-step-ico">{ico}</span><b>{t}</b></li>)}</ol>
          <p>{hi ? "पढ़ना मुफ़्त, आपके नाम के साथ।" : "Free to read, with your name on it."}</p>
        </section>
        <Link className="upx-hero" href="/leaderboard">
          <span className="upx-hero-ico" aria-hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M17 6h3v1a3 3 0 0 1-3 3M7 6H4v1a3 3 0 0 0 3 3" /></svg></span>
          <span className="upx-hero-txt">
            <b>{lead ? (hi ? `${lead.name} इस हफ़्ते के पेपर हीरो` : `${lead.name} is this week's Paper Hero`) : (hi ? "इस हफ़्ते के पहले पेपर हीरो बनें" : "Be this week's first Paper Hero")}</b>
            <small>{lead ? (hi ? `${lead.papers} पेपर · लीडरबोर्ड देखें` : `${lead.papers} ${lead.papers === 1 ? "paper" : "papers"} shared · See the leaderboard`) : (hi ? "इस हफ़्ते अभी कोई अपलोड नहीं हुआ" : "No uploads yet this week")}</small>
          </span>
          <svg className="upx-hero-go" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
        </Link>
      </aside>
    </main>
  );
}
