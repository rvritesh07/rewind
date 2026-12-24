import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Section } from "@/components/Info";
import { SITE } from "@/lib/site";
import { ADS_ON, FREE, REWARDS } from "@/lib/passRule";

export const metadata = { alternates: { canonical: "/terms" }, title: "Terms", description: "The few rules for using Rewind." };

export default function Terms() {
  return (
    <InfoPage title="Terms" updated="24 December 2026" lead="Using Rewind means you agree to these few rules.">
      <Section title="Using Rewind">
        <Cards items={[
          { t: "For your own study", d: "Rewind is free for personal exam preparation." },
          { t: "Papers as they are", d: "We check papers, but always confirm dates and syllabus with your board, university or exam body." },
          { t: "No bulk downloading", d: "No scraping, bots or attacks. We block automated access." },
          { t: "Revi can be wrong", d: "Its answers help you study; check anything important with your teacher or book." },
        ]} />
      </Section>
      {/* shown once the daily limits are switched on, so this page always says what students actually get */}
      {REWARDS && <Section title={ADS_ON ? "Free use, ads and Plus" : "Free use and Plus"}>
        <Cards items={[
          { t: "Reading stays free", d: "Opening and reading a paper never costs anything and never shows an ad." },
          { t: "Daily free limits", d: `Each day you get ${FREE.revi} new papers with Revi and ${FREE.dl} downloads free. A paper you've already opened stays yours.` },
          ...(ADS_ON ? [{ t: "Short ads, your choice", d: "Past the daily limit, a short ad from Google unlocks one more paper. You can always wait for tomorrow instead." }] : []),
          { t: "Rewind Plus", d: `A small optional one-time payment for ${ADS_ON ? "no ads and " : ""}no daily limits. The price is shown before you pay, and it never renews.` },
        ]} />
      </Section>}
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
