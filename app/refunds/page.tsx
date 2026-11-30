import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Section } from "@/components/Info";
import { SITE } from "@/lib/site";

export const metadata = { title: "Refunds and cancellation", description: "How cancelling and refunds work for Rewind Plus." };

export default function Refunds() {
  return (
    <InfoPage title="Refunds and cancellation" updated="1 December 2026" lead="Plus is a digital subscription you can stop anytime. Here is exactly how it works.">
      <Section title="Cancelling">
        <Cards items={[
          { t: "Monthly plan", d: "Cancel anytime from your account. You keep Plus until the end of the month you paid for, and you aren't charged again." },
          { t: "Exam pass", d: "A one-time payment for 3 months. It never renews, so there's nothing to cancel." },
        ]} />
      </Section>
      <Section title="Refunds">
        <Cards items={[
          { t: "Charged twice or by mistake", d: "Full refund. Write to us within 7 days of the payment." },
          { t: "Plus didn't work for you", d: "If Plus didn't switch on and we can't fix it, we refund the payment in full." },
          { t: "Change of mind", d: "Payments for time already started aren't refunded, but you can cancel so you're never charged again." },
          { t: "How long it takes", d: "Approved refunds go back to the same card, UPI or bank account within 5–7 working days." },
        ]} />
      </Section>
      <Section title="Ask for a refund">
        <p>Email <Mail to={SITE.support} /> from the email on your Rewind account, with the payment date and amount. We reply within 2 working days. See also <Link href="/plus">Rewind Plus</Link> and the <Link href="/terms">terms</Link>.</p>
      </Section>
    </InfoPage>
  );
}
