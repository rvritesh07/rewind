import SmartUpload from "@/components/SmartUpload";
import Doodle from "@/components/Doodle";
import { Tiles, type Tile } from "@/components/Hero";
import Scene from "@/components/Scene";
import Wanted from "@/components/Wanted";
import { cookies } from "next/headers";
import Link from "@/components/Link";
import { getLang } from "@/lib/lang";
import { getLeaderboard } from "@/lib/leaderboardServer";
export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/upload" }, title: "Upload a paper", description: "Share a past question paper. We file it under the right board, subject and year, with your name on it." };

// The upload page: the yellow panel does it all (components/StudentUpload); under it, the papers students asked for and what
// happens to an upload, with this month's Paper Hero.
export default async function UploadPage() {
  const lang = await getLang(); const hi = lang === "hi"; const lead = (await getLeaderboard("month", 3))[0];
  // still: the yellow panel above is already moving
  const steps: Tile[] = [
    { art: <Doodle d="plane" size={80} still />, t: hi ? "आप अपलोड करें" : "You upload", s: hi ? "फ़ोटो या PDF, एक पेपर के सारे पेज" : "Photos or a PDF, all pages of one paper" },
    { art: <Scene d="cabinet" size={80} later still />, t: hi ? "हम फ़ाइल करें" : "We file it", s: hi ? "सही बोर्ड, विषय और साल में" : "Under the right board, subject and year" },
    { art: <Scene d="juniors" size={80} later still />, t: hi ? "जूनियर्स पढ़ें" : "Juniors read", s: hi ? "मुफ़्त, आपके नाम के साथ" : "Free to read, with your name on it" },
  ];
  return (
    <main className="wrap rw-page">
      <SmartUpload lang={lang} signedIn={!!(await cookies()).get("rw_me")?.value} />
      <div className="su-below">
        <Wanted lang={lang} />
        <div>
          <Tiles row label={hi ? "अपलोड के बाद" : "What happens next"} items={steps} />
          <Link className="su-hero" href="/leaderboard">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5L3 8z" /></svg>
            {lead ? `${hi ? "इस महीने के हीरो" : "This month's hero"}: ${lead.name}, ${lead.papers} ${hi ? "पेपर" : lead.papers === 1 ? "paper" : "papers"}` : hi ? "इस महीने का हीरो अभी कोई नहीं। आप बनें" : "No Paper Hero yet this month. Be the first"}
          </Link>
        </div>
      </div>
    </main>
  );
}
