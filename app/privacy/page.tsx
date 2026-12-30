import Link from "@/components/Link";
import { Cards, InfoPage, Mail, Rows, Section } from "@/components/Info";
import { SITE } from "@/lib/site";
import { ADS_ON } from "@/lib/passRule";

export const metadata = { alternates: { canonical: "/privacy" }, title: "Privacy", description: "What Rewind keeps about you, and why." };

export default function Privacy() {
  return (
    <InfoPage title="Privacy" updated="28 December 2026" lead="We keep only what Rewind needs to work, and never sell your data.">
      <Section title="What we keep">
        <Rows items={[
          ["Your account", "Name and email (and your photo, if you sign in with Google) — to sign you in. We never see your Google password."],
          ["Saved papers", "So they show up on all your devices."],
          ["Papers you upload", "To publish them for other students, credited with your first name."],
          ["Revi history", "The papers you used Revi on, so you can reopen them."],
          ["Papers you download", "To count your free downloads each day."],
          ["Paper requests", "What you asked for, so we can find it."],
          ["Blog comments", "What you write under an article, shown with your first name and photo. An AI service (Groq or Cloudflare) checks it for abuse first. You can delete it any time."],
          ["Blog claps and views", "How many claps you gave an article, kept with your account, or with a random number in your browser if you aren't signed in. How often an article is opened, read and shared is only counted: not who did it."],
          ["Instagram messages", "If you message, comment to or mention @rewindpyq: what you wrote and your Instagram ID or username, so we can reply. An AI service (Groq or Cloudflare) reads what you wrote to write the reply."],
          ["Notifications", "Only if you allow them — to tell you when your paper is live."],
        ]} />
        <p style={{ marginTop: 12 }}>You don&apos;t need an account to read a paper; downloading one needs a free account. Without an account, nothing above is kept except requests and Instagram messages you send. Revi&apos;s AI only sees a paper&apos;s questions or the pages you show it — never your name or email.</p>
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
        <p>We also count visits ourselves: how many people opened a page that day, which kind of site or app they came from, and phone or computer. These are only daily totals. We don&apos;t keep who visited.</p>
        <p>When you rate Rewind or a paper, we keep your answer, linked to your account if you&apos;re signed in. Your words and first name show on the home page only if you tick the box that says so. Email us to take them down, or delete your account and they go with it.</p>
      </Section>
      <Section title="Revi, our study helper">
        <p>To answer a question, Revi sends that paper&apos;s text — or pictures of its pages when the paper is a scan — to Google&apos;s Gemini, and to Cloudflare&apos;s AI when Gemini is busy. A question you ask by speaking is sent to Cloudflare&apos;s speech service to be turned into text, and the recording is not kept. Your name, email and account never go with any of it.</p>
      </Section>
      <Section title="Paying for Rewind Plus">
        <p>Payments are handled by <a href="https://razorpay.com/privacy/" target="_blank" rel="noopener noreferrer">Razorpay</a>. Your card, UPI or bank details go straight to them and never reach Rewind. We keep only the payment&apos;s reference number and what it bought, which we need for receipts and refunds.</p>
      </Section>
      <Section title="Ads">
        {ADS_ON
          ? <p>Reading a paper never shows an ad. A short video ad is only an optional way to unlock extra Revi papers or downloads in a day. These ads come from Google, which may use cookies to show and measure them (<a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">how Google uses this data</a>). You can turn off personalised ads at <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>.</p>
          : <p>Rewind shows no ads today. We have applied to show ads from Google AdSense, so its script loads on our pages. Google and its partners may use cookies, your IP address and similar identifiers to choose, show and measure ads, based on your visits to Rewind and other websites (<a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">how Google uses this data</a>). You can turn off personalised ads at <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>.</p>}
      </Section>
      <Section title="Your choices">
        <p>Change your name or delete your account on the <Link href="/account">account page</Link> — papers you shared stay, without your name. Or email <Mail to={SITE.email} /> and we&apos;ll do it within 7 days.</p>
      </Section>
    </InfoPage>
  );
}
