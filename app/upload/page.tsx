import SmartUpload from "@/components/SmartUpload";
import { cookies } from "next/headers";
import Link from "next/link";
import { getLang } from "@/lib/lang";
import { getLeaderboard } from "@/lib/leaderboardServer";
export const dynamic = "force-dynamic";
export const metadata = { title: "Upload a paper", description: "Share a past question paper. We file it under the right board, subject and year, with your name on it." };

// The upload page: the upload box first; beside it (below on phones) what happens next and this week's Paper Hero.
export default async function UploadPage() {
  const lang = getLang(); const hi = lang === "hi"; const lead = (await getLeaderboard("week", 1))[0];
  const steps = hi
    ? [["आप अपलोड करें", "पेपर की फ़ोटो या PDF"], ["हम उसे फ़ाइल करें", "दोबारा टाइप करके, विषय और साल में"], ["जूनियर्स को मिले", "पढ़ना मुफ़्त, आपके नाम के साथ"]]
    : [["You upload it", "Photos or a PDF of the paper"], ["We file it", "Retyped and filed by subject and year"], ["Juniors find it", "Free to read, with your name on it"]];
  return (
    <main className="wrap upx">
      <header className="upx-head">
        <h1>{hi ? "पेपर अपलोड करें" : "Upload a paper"}</h1>
        <p>{hi ? "पुराना पेपर शेयर करें। हम उसे बोर्ड, विषय और साल में रखते हैं, आपके नाम के साथ।" : "Share a past paper. We file it by board, subject and year, and credit you."}</p>
      </header>
      <div className="upx-box"><SmartUpload signedIn={!!cookies().get("rw_me")?.value} /></div>
      <aside className="upx-side">
        <section className="upx-how" aria-labelledby="upx-how-h">
          <h2 id="upx-how-h">{hi ? "आगे क्या होता है" : "What happens next"}</h2>
          <ol>{steps.map(([a, b], i) => <li key={i}><span aria-hidden>{i + 1}</span><div><b>{a}</b><small>{b}</small></div></li>)}</ol>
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
