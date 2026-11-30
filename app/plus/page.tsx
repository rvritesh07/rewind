import Link from "@/components/Link";
import { Cards, InfoPage, Section } from "@/components/Info";
import { FREE } from "@/lib/passRule";
import { PLANS } from "@/lib/site";
import "./plus.css";

export const metadata = { title: "Rewind Plus", description: "No ads and no daily limits on Revi and downloads. From ₹29 a month." };

// What Plus costs and gives. Reading papers is free for everyone either way; Plus only lifts the daily limits.
export default function Plus() {
  return (
    <InfoPage title="Rewind Plus" lead="No ads, no daily limits. Reading papers stays free for everyone.">
      <ul className="plans">{PLANS.map((p) => (
        <li key={p.id} className={`plan${p.best ? " best" : ""}`}>
          {p.best && <span className="plan-tag">Exam season</span>}
          <b className="plan-name">{p.name}</b>
          <p className="plan-price"><strong>₹{p.price}</strong><span>{p.per}</span></p>
          <small>{p.note}</small>
          <button type="button" className="plan-go" disabled>Coming soon</button>
        </li>))}
      </ul>
      <Section title="What you get">
        <Cards items={[
          { t: "No ads", d: "Never see an ad on Rewind." },
          { t: "Revi on every paper", d: `No daily limit (free accounts get ${FREE.revi} new papers a day).` },
          { t: "Unlimited downloads", d: `No daily limit (free use gets ${FREE.dl} a day).` },
        ]} />
      </Section>
      <Section title="Good to know">
        <p>Prices are in Indian rupees and include all taxes. Payments are handled securely by Razorpay; we never see your card or UPI details. Cancel anytime from your account. See <Link href="/refunds">refunds and cancellation</Link> and the <Link href="/terms">terms</Link>.</p>
      </Section>
    </InfoPage>
  );
}
