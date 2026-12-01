import { SITE } from "@/lib/site";
import { Cards, InfoPage, Section } from "@/components/Info";

export const metadata = { alternates: { canonical: "/removal" }, title: "Removal requests", description: "How to ask Rewind to take down a paper you own." };

// A plain page for anyone who owns a paper on Rewind and wants it taken down. The paper page links here with ?paper=<id>,
// so the email arrives with the paper's link already filled in.
export default async function Removal(props: { searchParams: Promise<{ paper?: string }> }) {
  const searchParams = await props.searchParams;
  const id = /^[0-9a-f-]{36}$/i.test(searchParams.paper || "") ? searchParams.paper : "";
  const link = id ? `${SITE.url}/paper/${id}` : "";
  const body = [
    "Hello Rewind team,", "",
    `Paper link(s): ${link || "(paste the link of each paper here)"}`,
    "Who I am / who I represent: ", "What I own (for example: our website's copy, our watermark, our typed version): ",
    "Where the original is published (link, if any): ", "",
    "I confirm the information above is correct.",
  ].join("\n");
  const mail = `mailto:${SITE.removals}?subject=${encodeURIComponent("Removal request" + (id ? ` · ${id}` : ""))}&body=${encodeURIComponent(body)}`;
  return (
    <InfoPage art="removal" title="Removal requests" lead="If a paper on Rewind is yours and you don't want it here, we'll take it down.">
      <Section title="How it works">
        <Cards steps items={[
          { t: "Email us", d: "The button below writes the email for you." },
          { t: "Tell us what's yours", d: "The paper's link, who you are, and what you own — your scan, typed copy or watermark." },
          { t: "We take it down", d: "We reply by email and remove the paper once the request checks out." },
        ]} />
        <div className="info-actions" style={{ marginTop: 16 }}><a className="main" href={mail}>Email a removal request</a></div>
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
