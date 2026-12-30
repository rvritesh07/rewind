import Link from "@/components/Link";
import Doodle from "@/components/Doodle";
import { ADS_ON, FREE } from "@/lib/passRule";
import PlusPlans from "./PlusPlans";
import "./plus.css";

export const metadata = { alternates: { canonical: "/plus" }, title: "Support Rewind", description: "Help keep every question paper free to read. Supporters get Rewind Plus: no daily limits, from ₹29." };

const PAYS = [
  { d: "server", t: "Servers", s: "30,000+ papers, open day and night." },
  { d: "rub", t: "Clear papers", s: "Blurry photos, cleaned and retyped." },
  { d: "magnet", t: "New papers", s: "The ones students keep asking for." },
] as const;
const Tick = <svg className="px-tick" viewBox="0 0 24 24" width="24" height="24" role="img" aria-label="Yes"><path d="M4 13.2c1.8 1.5 3 3 4.6 5.3C11.8 12.4 15 8.4 20.4 4.6" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
// what's the same for everyone comes first: papers stay free either way. "No ads" only once there are ads (lib/passRule ADS_ON)
const ROWS: [string, React.ReactNode, React.ReactNode][] = [
  ["Read every paper", Tick, Tick],
  ["Downloads", `${FREE.dl} a day`, "Unlimited"],
  ["Papers with Revi", `${FREE.revi} a day`, "Unlimited"],
  ...(ADS_ON ? [["No ads", "–", Tick] as [string, React.ReactNode, React.ReactNode]] : []),
  ["Badge on your name", "–", Tick],
];

// Supporting Rewind: who it helps, the two amounts, what the money does, and the thank-you (Rewind Plus). Reading papers
// is free for everyone either way; Plus only lifts the daily limits.
export default function Plus() {
  return (
    <main className="wrap rw-page px">
      <header className="px-hero">
        <Doodle d="maker" size={300} />
        <div><h1>Help keep Rewind free</h1><p>One student builds and runs it. Your support pays the bills.</p></div>
      </header>
      <PlusPlans />
      <section className="px-sec" aria-labelledby="px-pays">
        <h2 id="px-pays">What your support does</h2>
        <ul className="px-pays">{PAYS.map((p) => <li key={p.d}><Doodle d={p.d} size={128} /><div><b>{p.t}</b><small>{p.s}</small></div></li>)}</ul>
      </section>
      <section className="px-sec" aria-labelledby="px-gets">
        <h2 id="px-gets">And a thank-you: Rewind Plus</h2>
        <table className="px-table"><thead><tr><th><span className="sr">What you get</span></th><th>Free</th><th><span className="plus-chip">Plus</span></th></tr></thead>
          <tbody>{ROWS.map(([t, free, plus]) => <tr key={t}><th scope="row">{t}</th><td>{free}</td><td>{plus}</td></tr>)}</tbody></table>
      </section>
      <p className="px-fine">
        Prices in Indian rupees, all taxes included. Paid securely through Razorpay; we never see your payment details.
        Your support buys Rewind Plus, so it isn&apos;t a tax-deductible donation. <Link href="/refunds">Refunds</Link> · <Link href="/terms">Terms</Link>
      </p>
    </main>
  );
}
