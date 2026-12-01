import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Section } from "@/components/Info";
import { SITE } from "@/lib/site";

export const metadata = { alternates: { canonical: "/refunds" }, title: "Refunds and cancellation", description: "How cancelling and refunds work for Rewind Plus." };

export default function Refunds() {
  return (
    <InfoPage art="refunds" title="Refunds and cancellation" updated="1 December 2026" lead="Plus is a one-time payment that never renews. Here is exactly how refunds work.">
      <Section title="Cancelling">
        <p>Both plans are one payment: a month or 3 months of Plus. Nothing renews or charges you again, so there is nothing to cancel.</p>
      </Section>
      <Section title="Refunds">
        <Cards items={[
          { t: "Charged twice or by mistake", d: "Full refund. Write to us within 7 days of the payment." },
          { t: "Plus didn't work for you", d: "If Plus didn't switch on and we can't fix it, we refund the payment in full." },
          { t: "Change of mind", d: "Plus starts right after payment, so time already started isn't refunded." },
          { t: "How long it takes", d: "Approved refunds go back to the same card, UPI or bank account within 5–7 working days." },
        ]} />
      </Section>
      <Section title="Ask for a refund">
        <p>Email <Mail to={SITE.support} /> from the email on your Rewind account, with the payment date and amount. We reply within 2 working days. See also <Link href="/plus">Rewind Plus</Link> and the <Link href="/terms">terms</Link>.</p>
      </Section>
    </InfoPage>
  );
}
