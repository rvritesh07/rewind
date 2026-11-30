import Link from "@/components/Link";
import Donate from "@/components/Donate";
import { getLang } from "@/lib/lang";
import { DONATE, donateOn } from "@/lib/site";

export const metadata = { title: "Support Rewind", description: "Rewind is free for every student, with no ads. If it helped you, you can help cover its running costs." };

export default async function SupportPage() {
  const lang = await getLang(); const hi = lang === "hi";
  return (
    <main className="wrap sp2">
      <header className="sp2-head">
        <h1>{hi ? "Rewind को सपोर्ट करें" : "Support Rewind"}</h1>
        <p>{hi ? "Rewind हर स्टूडेंट के लिए मुफ़्त है, बिना ऐड के। आपका सहयोग होस्टिंग, PDF स्टोरेज और स्कैन किए पेपर पढ़ने का खर्च उठाता है।" : "Rewind is free for every student, with no ads. Your support pays for hosting, PDF storage and reading scanned papers."}</p>
      </header>
      {donateOn() ? <Donate lang={lang} upi={DONATE.upi} upiName={DONATE.upiName} paypal={DONATE.paypal} merchant={DONATE.merchant} /> : (
        <p className="sp-soon">{hi ? "डोनेशन जल्द शुरू होगा।" : "Donations are opening soon."}</p>
      )}
      <p className="sp2-fine">{hi ? "देना पूरी तरह वैकल्पिक है — हर पेपर हमेशा मुफ़्त रहेगा। यह टैक्स-छूट वाला दान नहीं है।" : "Giving is optional — every paper stays free either way. Not tax-deductible."}{" "}
        {hi ? <>पैसे की जगह <Link href="/upload">एक पेपर शेयर करें</Link>।</> : <>You can also help by <Link href="/upload">sharing a paper</Link>.</>}</p>
    </main>
  );
}
