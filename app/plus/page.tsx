import Link from "@/components/Link";
import { Cards, InfoPage, Section } from "@/components/Info";
import { FREE } from "@/lib/passRule";
import PlusPlans from "./PlusPlans";
import "./plus.css";

export const metadata = { title: "Rewind Plus", description: "No ads and no daily limits on Revi and downloads. From ₹29 a month." };

// What Plus costs and gives. Reading papers is free for everyone either way; Plus only lifts the daily limits.
export default function Plus() {
  return (
    <InfoPage title="Rewind Plus" lead="No ads, no daily limits. Reading papers stays free for everyone.">
      <PlusPlans />
      <Section title="What you get">
        <Cards items={[
          { t: "No ads", d: "Never see an ad on Rewind." },
          { t: "Revi on every paper", d: `No daily limit (free accounts get ${FREE.revi} new papers a day).` },
          { t: "Unlimited downloads", d: `No daily limit (free use gets ${FREE.dl} a day).` },
        ]} />
      </Section>
      <Section title="Good to know">
        <p>Prices are in Indian rupees and include all taxes. Payments are handled securely by Razorpay; we never see your card or UPI details. Plus never renews on its own, so there is nothing to cancel. See <Link href="/refunds">refunds and cancellation</Link> and the <Link href="/terms">terms</Link>.</p>
      </Section>
    </InfoPage>
  );
}
