import Link from "next/link";
import Rewi from "@/components/Rewi";
import Donate from "@/components/Donate";
import { getLang } from "@/lib/lang";
import { DONATE, donateOn } from "@/lib/site";

export const metadata = { title: "Support Rewind", description: "Rewind is free for every student — no ads, no paywall. If it helped you, you can chip in to keep it running." };

export default function SupportPage() {
  const lang = getLang(); const hi = lang === "hi";
  return (
    <main className="v6 sp">
      <section className="sp-hero"><div className="wrap">
        <div className="sp-t">
          <span className="eyebrow">{hi ? "❤️ Rewind को सपोर्ट करें" : "❤️ Support Rewind"}</span>
          <h1>{hi ? <>हमेशा फ़्री। <em>आपकी मदद से।</em></> : <>Free for everyone. <em>Kept alive by you.</em></>}</h1>
          <p className="sub">{hi ? "Rewind पर हर पेपर मुफ़्त है — न ऐड, न पेवॉल, न लॉगिन की ज़बरदस्ती। सर्वर, स्टोरेज और पेपर पढ़ने वाला AI पैसे लेते हैं। अगर Rewind ने आपकी तैयारी में मदद की, तो छोटा-सा योगदान इसे सबके लिए फ़्री रखता है।" : "Every paper on Rewind is free — no ads, no paywall, no forced sign-up. The servers, storage and the AI that reads papers cost money. If Rewind helped your preparation, a small contribution keeps it free for the next student."}</p>
        </div>
        <div className="sp-art"><Rewi name="donate-heart" /></div>
      </div></section>
      <div className="wrap sp-body">
        {donateOn() ? <Donate lang={lang} upi={DONATE.upi} upiName={DONATE.upiName} paypal={DONATE.paypal} merchant={DONATE.merchant} /> : (
          <p className="sp-soon">{hi ? "डोनेशन जल्द शुरू होगा।" : "Donations are opening soon."}</p>
        )}
        <div className="sp-notes">
          <h3>{hi ? "आपका पैसा कहाँ जाता है" : "Where your money goes"}</h3>
          <ul>
            <li>{hi ? "वेबसाइट होस्टिंग और डेटाबेस" : "Website hosting and the database"}</li>
            <li>{hi ? "हज़ारों PDF की स्टोरेज" : "Storage for thousands of PDFs"}</li>
            <li>{hi ? "स्कैन किए पेपर पढ़ने और दोबारा टाइप करने वाला AI" : "The AI that reads and retypes scanned papers"}</li>
          </ul>
          <p>{hi ? "दान पूरी तरह वैकल्पिक है। हर पेपर हमेशा फ़्री रहेगा, चाहे आप दें या नहीं। यह टैक्स-छूट वाला डोनेशन नहीं है।" : "Giving is completely optional — every paper stays free whether you give or not. This is a personal contribution, not a tax-deductible donation."}</p>
          <p>{hi ? <>पैसे नहीं? कोई बात नहीं — <Link href="/upload">एक पेपर शेयर करें</Link>, वो भी उतनी ही बड़ी मदद है।</> : <>Can&apos;t give money? No problem — <Link href="/upload">share a paper</Link>. That helps just as much.</>}</p>
        </div>
      </div>
    </main>
  );
}
