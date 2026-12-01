import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Section } from "@/components/Info";
import { SITE } from "@/lib/site";

export const metadata = { alternates: { canonical: "/shipping" }, title: "Shipping and delivery", description: "Rewind Plus is delivered online, straight to your account." };

export default function Shipping() {
  return (
    <InfoPage art="shipping" title="Shipping and delivery" updated="1 December 2026" lead="Rewind sells nothing physical, so nothing is shipped.">
      <Section>
        <Cards items={[
          { t: "Delivered online", d: "Rewind Plus switches on in your Rewind account right after payment." },
          { t: "Instant", d: "Usually within a minute. If it takes longer than an hour, write to us." },
          { t: "No shipping charges", d: "There is nothing to post, so there are no delivery fees." },
        ]} />
      </Section>
      <Section title="Plus not showing?">
        <p>Email <Mail to={SITE.support} /> with your payment date and amount. If we can&apos;t switch it on, you get a full refund (see <Link href="/refunds">refunds and cancellation</Link>).</p>
      </Section>
    </InfoPage>
  );
}
