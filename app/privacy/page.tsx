import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Rows, Section } from "@/components/Info";
import { SITE } from "@/lib/site";

export const metadata = { alternates: { canonical: "/privacy" }, title: "Privacy", description: "What Rewind keeps about you, and why." };

export default function Privacy() {
  return (
    <InfoPage art="privacy" title="Privacy" updated="30 November 2026" lead="We keep only what Rewind needs to work. No selling your data, no tracking you across other sites.">
      <Section title="What we keep">
        <Rows items={[
          ["Your account", "Name and email (and your photo, if you sign in with Google) — to sign you in. We never see your Google password."],
          ["Saved papers", "So they show up on all your devices."],
          ["Papers you upload", "To publish them for other students, credited with your first name."],
          ["Revi history", "The papers you used Revi on, so you can reopen them."],
          ["Paper requests", "What you asked for, so we can find it."],
          ["Notifications", "Only if you allow them — to tell you when your paper is live."],
        ]} />
        <p style={{ marginTop: 12 }}>You don&apos;t need an account to read or download. Without one, nothing above is kept except requests you send. Revi&apos;s AI only sees a paper&apos;s questions or the pages you show it — never your name or email.</p>
      </Section>
      <Section title="Kept only on your phone or computer">
        <p>Language, look and theme, papers you opened recently, and offline copies of your saved papers. Clearing your browser removes them.</p>
      </Section>
      <Section title="Keeping Rewind safe">
        <Cards items={[
          { t: "Bot check", d: "Cloudflare Turnstile checks you're a person before papers open, and leaves a 12-hour cookie so it doesn't ask again." },
          { t: "Fair-use limits", d: "Your IP address is used to stop bulk downloads and spam, and kept for a few days at most." },
        ]} />
      </Section>
      <Section title="Improving Rewind">
        <p>We use Microsoft Clarity to see how pages are used (where people tap and scroll) so we can fix what&apos;s confusing. Text you type is hidden from it, and it never gets your name or email. Microsoft&apos;s <a href="https://privacy.microsoft.com/privacystatement" target="_blank" rel="noopener noreferrer">privacy statement</a> applies.</p>
      </Section>
      <Section title="Ads">
        <p>Reading a paper never shows an ad. A short video ad is only an optional way to unlock extra Revi papers or downloads in a day. These ads come from Google, which may use cookies to show and measure them (<a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">how Google uses this data</a>). You can turn off personalised ads at <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>. A small cookie counts today&apos;s free downloads.</p>
      </Section>
      <Section title="Your choices">
        <p>Change your name or delete your account on the <Link href="/account">account page</Link> — papers you shared stay, without your name. Or email <Mail to={SITE.email} /> and we&apos;ll do it within 7 days.</p>
      </Section>
    </InfoPage>
  );
}
