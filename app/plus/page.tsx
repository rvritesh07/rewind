import Link from "@/components/Link";
import { ADS_ON, FREE } from "@/lib/passRule";
import PlusPlans from "./PlusPlans";
import "./plus.css";

export const metadata = { alternates: { canonical: "/plus" }, title: "Support Rewind", description: "Help keep every question paper free to read. Supporters get Rewind Plus: no daily limits, from ₹29." };

// "No ads" only once there are ads to be free of (lib/passRule ADS_ON)
const PERKS = [
  ...(ADS_ON ? [{ t: "No ads", short: "No ads", d: "Never see an ad on Rewind." }] : []),
  { t: "Revi on every paper", short: "Unlimited Revi", d: `No daily limit. Free accounts get ${FREE.revi} new papers a day.` },
  { t: "Unlimited downloads", short: "Unlimited downloads", d: `No daily limit. Free use gets ${FREE.dl} a day.` },
];
const Tick = <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// What Plus costs and gives. Reading papers is free for everyone either way; Plus only lifts the daily limits.
export default function Plus() {
  return (
    <main className="wrap rw-page px">
      <header className="px-hero">
        <h1>Help keep Rewind free</h1>
        <p className="px-why">One student builds and runs Rewind. Your support helps pay for the servers, so every paper stays free to read for everyone.</p>
        <ul className="px-chips">{PERKS.map((p) => <li key={p.t}>{Tick}{p.short}</li>)}</ul>
      </header>
      <PlusPlans />
      <section className="px-perks" aria-label="What you get">
        <h2>Our thank-you to supporters: Rewind Plus</h2>
        <ul>{PERKS.map((p) => <li key={p.t} className="rw-card"><b>{p.t}</b><small>{p.d}</small></li>)}</ul>
      </section>
      <p className="px-fine">
        Prices in Indian rupees, all taxes included. Paid securely through Razorpay with UPI, card or netbanking; we never see your payment details.
        Your support buys Rewind Plus, so it isn&apos;t a tax-deductible donation. It never renews on its own. <Link href="/refunds">Refunds</Link> · <Link href="/terms">Terms</Link>
      </p>
    </main>
  );
}
