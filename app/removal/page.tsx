import RemovalMail from "@/components/RemovalMail";
import { Cards, InfoPage, Section } from "@/components/Info";

export const metadata = { alternates: { canonical: "/removal" }, title: "Removal requests", description: "How to ask Rewind to take down a paper you own." };

// A plain page for anyone who owns a paper on Rewind and wants it taken down. The paper page links here with #paper=<id>
// (not ?paper=: robots opened that once per paper), so the email arrives with the paper's link already filled in.
export default function Removal() {
  return (
    <InfoPage title="Removal requests" lead="If a paper on Rewind is yours and you don't want it here, we'll take it down.">
      <Section title="How it works">
        <Cards steps items={[
          { t: "Email us", d: "The button below writes the email for you." },
          { t: "Tell us what's yours", d: "The paper's link, who you are, and what you own — your scan, typed copy or watermark." },
          { t: "We take it down", d: "We reply by email and remove the paper once the request checks out." },
        ]} />
        <div className="info-actions" style={{ marginTop: 16 }}><RemovalMail /></div>
      </Section>
      <Section title="Where papers come from">
        <p>Most come straight from board and university websites; some from students or other study sites. Each paper&apos;s page shows its source.</p>
      </Section>
      <Section title="Wrong or broken paper?">
        <p>Use &ldquo;Something wrong with this paper?&rdquo; on that paper&apos;s page — it reaches the same inbox.</p>
      </Section>
    </InfoPage>
  );
}
