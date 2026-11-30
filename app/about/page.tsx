import Link from "@/components/Link";
export const metadata = { title: "About", description: "Who makes Rewind and why." };
export default function About() {
  return (
    <main className="wrap legal">
      <h1>About Rewind</h1>
      <p>Rewind is a free library of previous year question papers — university semesters, school boards, entrance and government job exams — in one place, on any phone.</p>
      <p>It&apos;s built by students of <b>St. Xavier&apos;s College, Maharo, Dumka</b>. We know the struggle of hunting for last year&apos;s paper the night before an exam, scrolling through blurry photos in WhatsApp groups. So we collect the papers — the original scans wherever we can find them, and a clean questions-only retype when the only copy around is messy — and file them by board or university, class or course, subject and year.</p>
      <h2>How it stays free</h2>
      <p>No ads, no paywall, no sign-up needed to read or download. Students like you keep it growing by sharing the papers they have.</p>
      <h2>Help us</h2>
      <ul>
        <li><Link href="/upload">Upload a paper</Link> you have — a photo or PDF is enough.</li>
        <li>Can&apos;t find one? <Link href="/papers">Search</Link> and use “Request it” at the bottom.</li>
        <li>Share Rewind in your class group.</li>
      </ul>
      <h2>Contact</h2>
      <p>Suggestions, mistakes in a paper, or removal requests: <a href="mailto:rkritesh2580@gmail.com">rkritesh2580@gmail.com</a></p>
    </main>
  );
}
