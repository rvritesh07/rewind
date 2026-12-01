import Link from "@/components/Link";
import RequestPaper from "@/components/RequestPaper";
import { Cards, InfoPage, Mail, Rows, Section } from "@/components/Info";
import { getLang } from "@/lib/lang";
import { SITE } from "@/lib/site";

export const metadata = { alternates: { canonical: "/contact" }, title: "Contact", description: "Reach the Rewind team." };

// The quickest way for each kind of message, then the inbox for everything else.
export default async function Contact() {
  const lang = await getLang();
  return (
    <InfoPage art="contact" help={false} title="Contact" lead="Pick what you need — most things have a quicker way than email.">
      <Section>
        <Cards items={[
          { t: "A paper is wrong or won't open", d: "Use “Something wrong with this paper?” at the bottom of that paper's page." },
          { t: "You own a paper on Rewind", d: "Ask us to take it down — we act on every request.", href: "/removal" },
          { t: "You have papers to share", d: "Photos or a PDF from any phone, credited to you.", href: "/upload" },
          { t: "Your account", d: "Change your name, sign out or delete your account.", href: "/account" },
        ]} />
      </Section>
      <Section><RequestPaper lang={lang} /></Section>
      <Section title="Anything else">
        <div className="info-actions"><a className="main" href={`mailto:${SITE.email}`}>Email us</a></div>
        <p style={{ marginTop: 10 }}><Mail to={SITE.email} /> · We read every message.</p>
      </Section>
      <Section title="Business details">
        <Rows items={[
          ["Run by", SITE.owner],
          ["Email", <Mail key="e" to={SITE.support} />],
          ...(SITE.phone ? [["Phone", <a key="p" href={`tel:${SITE.phone.replace(/\s/g, "")}`}>{SITE.phone}</a>] as [string, React.ReactNode]] : []),
          ...(SITE.address ? [["Address", SITE.address] as [string, React.ReactNode]] : []),
        ]} />
      </Section>
    </InfoPage>
  );
}
