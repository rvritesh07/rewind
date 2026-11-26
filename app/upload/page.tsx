import SmartUpload from "@/components/SmartUpload";
import { cookies } from "next/headers";
import { UploadHero } from "@/components/UploadBanner";
import { getLang } from "@/lib/lang";
import LeaderBanner from "@/components/LeaderBanner";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";
export const dynamic = "force-dynamic";
export const metadata = { title: "Upload a question paper", description: "Share a previous year question paper. We retype it and file it under the right board, class, subject and year." };
export default async function UploadPage() {
  const lang = getLang(); const [top, sum] = await Promise.all([getLeaderboard("week", 1), getLbSummary()]);
  return (
    <main className="wrap up-page">
      <header className="ptop"><h1>{lang === "hi" ? "प्रश्न पत्र अपलोड करें" : "Upload a question paper"}</h1>
        <p>{lang === "hi" ? "फ़ोटो या PDF भेजें। हम उसे सही बोर्ड, विषय और साल में रखते हैं — आपके नाम के साथ।" : "Send photos or a PDF. We file it under the right board, subject and year, with your name on it."}</p></header>
      <div className="up6-grid"><div className="up-box"><SmartUpload signedIn={!!cookies().get("rw_me")?.value} /></div>
        <aside className="up6-help"><h3>{lang === "hi" ? "धुंधला भी चलेगा" : "Blurry is fine"}</h3><p>{lang === "hi" ? "स्कैन या फ़ोटो वाले पेपर साफ़ करके दोबारा टाइप किए जाते हैं, ताकि हर फ़ोन पर पढ़ सकें।" : "Scanned or photographed papers are cleaned and retyped so they read well on any phone."}</p></aside></div>
      <UploadHero lang={lang} />
      <div className="lb-up-wrap"><LeaderBanner lang={lang} top={top} sum={sum} compact noUpload /></div>
    </main>
  );
}
