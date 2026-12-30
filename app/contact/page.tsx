import Doodle from "@/components/Doodle";
import { Tiles } from "@/components/Hero";
import Scene from "@/components/Scene";
import { InfoPage, Mail, Rows, Section } from "@/components/Info";
import { SITE } from "@/lib/site";

export const metadata = { alternates: { canonical: "/contact" }, title: "Contact", description: "Reach the Rewind team." };

// The quickest way for each kind of message, then the inbox for everything else.
export default function Contact() {
  return (
    <InfoPage help={false} title="Contact" lead="Most things have a quicker way than email." art={<Scene d="mail" size={210} />}>
      <Section>
        <Tiles items={[
          { art: <Scene d="chat" size={124} later />, t: "Common questions", s: "Papers, downloads, Revi and your account.", href: "/faq" },
          { art: <Scene d="chute" size={124} later />, t: "A paper is missing", s: "Tell us which one and we'll look for it.", href: "/request" },
          { art: <Scene d="snap" size={124} later />, t: "You have a paper to share", s: "Photos or a PDF from any phone, with your name on it.", href: "/upload" },
          { art: <Scene d="rub" size={124} later />, t: "A paper is wrong or won't open", s: "Open that paper, scroll down and tap “Something wrong with this paper?”." },
          { art: <Doodle d="lock" size={124} />, t: "You own a paper on Rewind", s: "Ask us to take it down. We act on every request.", href: "/removal" },
          { art: <Scene d="door" size={124} later />, t: "Your account", s: "Change your name, sign out or delete it.", href: "/account" },
        ]} />
      </Section>
      <Section title="Anything else">
        <div className="info-actions"><a className="main" href={`mailto:${SITE.email}`}>Email us</a></div>
        <p style={{ marginTop: 10 }}><Mail to={SITE.email} /> · We read every message.</p>
      </Section>
      <Section title="Business details">
        <Rows items={[
          ["Run by", SITE.owner],
          ["Email", <Mail key="e" to={SITE.support} />],
        ]} />
      </Section>
    </InfoPage>
  );
}
