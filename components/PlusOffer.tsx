import Link from "@/components/Link";
import type { Lang } from "@/lib/i18n";
import { ADS_ON } from "@/lib/passRule";
import { PLANS } from "@/lib/site";

// "Get Rewind Plus": one tappable row for students without Plus, in the header menu and on the account page.
// Callers show it only when Plus is open and the student doesn't have it.
const from = Math.min(...PLANS.map((p) => p.price));
export default function PlusOffer({ lang, onClick }: { lang: Lang; onClick?: () => void }) {
  const hi = lang === "hi";
  return (
    <Link href="/plus" className="plus-offer" onClick={onClick}>
      <span className="plus-offer-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" /></svg></span>
      <span className="plus-offer-t"><b>{hi ? "Rewind को सपोर्ट करें" : "Support Rewind"}</b><small>{hi ? `${ADS_ON ? "कोई ऐड नहीं, " : ""}कोई रोज़ की लिमिट नहीं · ₹${from} से` : `${ADS_ON ? "No ads, " : ""}No daily limits · from ₹${from}`}</small></span>
      <svg className="plus-offer-go" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
    </Link>);
}
