import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Section } from "@/components/Info";
import { SITE } from "@/lib/site";

export const metadata = { title: "Terms", description: "The few rules for using Rewind." };

export default function Terms() {
  return (
    <InfoPage title="Terms" updated="30 November 2026" lead="Using Rewind means you agree to these few rules.">
      <Section title="Using Rewind">
        <Cards items={[
          { t: "For your own study", d: "Rewind is free for personal exam preparation." },
          { t: "Papers as they are", d: "We check papers, but always confirm dates and syllabus with your board, university or exam body." },
          { t: "No bulk downloading", d: "No scraping, bots or attacks. We block automated access." },
          { t: "Revi can be wrong", d: "Its answers help you study; check anything important with your teacher or book." },
        ]} />
      </Section>
      <Section title="Uploading papers">
        <Cards items={[
          { t: "Question papers only", d: "No answer keys, notes or books, and only papers you're allowed to share." },
          { t: "Free for everyone", d: "You let Rewind clean, file and publish your paper for students, with credit to you." },
          { t: "We may edit or remove", d: "Uploads can be re-filed, retyped or taken down." },
        ]} />
      </Section>
      <Section title="Your account">
        <p>Keep your login safe — you're responsible for what happens on your account. We may suspend accounts that break these rules.</p>
      </Section>
      <Section title="Questions or removals">
        <p>See <Link href="/removal">removal requests</Link> if a paper is yours, or email <Mail to={SITE.email} />. If these terms change, the date above changes too.</p>
      </Section>
    </InfoPage>
  );
}
