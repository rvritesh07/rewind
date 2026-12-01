import Link from "@/components/Link";
import { FREE } from "@/lib/passRule";
import PlusPlans from "./PlusPlans";
import "./plus.css";

export const metadata = { title: "Rewind Plus", description: "No ads and no daily limits on Revi and downloads. From ₹29 a month." };

const PERKS = [
  { t: "No ads", d: "Never see an ad on Rewind." },
  { t: "Revi on every paper", d: `No daily limit. Free accounts get ${FREE.revi} new papers a day.` },
  { t: "Unlimited downloads", d: `No daily limit. Free use gets ${FREE.dl} a day.` },
];
const Tick = <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// What Plus costs and gives. Reading papers is free for everyone either way; Plus only lifts the daily limits.
export default function Plus() {
  return (
    <main className="wrap px">
      <header className="px-hero">
        <span className="plus-chip">Plus</span>
        <h1>Study without limits</h1>
        <p>No ads, no daily limits. Reading papers stays free for everyone.</p>
      </header>
      <PlusPlans />
      <section className="px-perks" aria-label="What you get">
        <h2>Every plan includes</h2>
        <ul>{PERKS.map((p) => <li key={p.t}><span className="px-ok">{Tick}</span><div><b>{p.t}</b><small>{p.d}</small></div></li>)}</ul>
      </section>
      <p className="px-fine">
        Prices in Indian rupees, all taxes included. Paid securely through Razorpay with UPI, card or netbanking; we never see your payment details.
        Plus never renews on its own. <Link href="/refunds">Refunds</Link> · <Link href="/terms">Terms</Link>
      </p>
    </main>
  );
}
