import Link from "@/components/Link";
import { FREE } from "@/lib/passRule";
import PlusPlans from "./PlusPlans";
import "./plus.css";

export const metadata = { alternates: { canonical: "/plus" }, title: "Rewind Plus", description: "No ads and no daily limits on Revi and downloads. From ₹29 a month." };

const PERKS = [
  { t: "No ads", short: "No ads", d: "Never see an ad on Rewind." },
  { t: "Revi on every paper", short: "Unlimited Revi", d: `No daily limit. Free accounts get ${FREE.revi} new papers a day.` },
  { t: "Unlimited downloads", short: "Unlimited downloads", d: `No daily limit. Free use gets ${FREE.dl} a day.` },
];
// the Plus pass (blue, with the yellow spark) floating above a stack of papers, in the info pages' soft white style
const PASS = <svg className="ia px-pass" viewBox="0 0 150 104" aria-hidden="true" focusable="false">
  <g fill="#fff"><rect x="22" y="80" width="106" height="12" rx="3" fillOpacity=".95" /><rect x="26" y="70" width="100" height="11" rx="3" fillOpacity=".75" /><rect x="18" y="91" width="114" height="11" rx="3" fillOpacity=".95" /></g>
  <ellipse cx="76" cy="66" rx="34" ry="4" fill="#141B34" fillOpacity=".12" />
  <g transform="rotate(-10 76 34)"><rect x="40" y="10" width="72" height="46" rx="8" fill="#2F6BEA" /><rect x="40" y="10" width="72" height="46" rx="8" fill="url(#pxg)" />
    <path d="M58 22l2.6 6.4 6.4 2.6-6.4 2.6L58 40l-2.6-6.4-6.4-2.6 6.4-2.6z" fill="#FFD43B" /><rect x="76" y="42" width="26" height="4" rx="2" fill="#fff" fillOpacity=".55" /></g>
  <defs><linearGradient id="pxg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset=".6" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
</svg>;
const Tick = <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// What Plus costs and gives. Reading papers is free for everyone either way; Plus only lifts the daily limits.
export default function Plus() {
  return (
    <main className="wrap px">
      <header className="px-hero">
        {/* the sky strip of the info pages, with the Plus pass floating over a stack of papers */}
        <div className="info-art px-art" aria-hidden="true">{PASS}</div>
        <h1>Study without limits</h1>
        <ul className="px-chips">{PERKS.map((p) => <li key={p.t}>{Tick}{p.short}</li>)}</ul>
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
