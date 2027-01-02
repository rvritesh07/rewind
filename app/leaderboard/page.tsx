import Doodle from "@/components/Doodle";
import Hero, { Tiles } from "@/components/Hero";
import Scene from "@/components/Scene";
import Link from "@/components/Link";
import BadgeIcon from "@/components/BadgeIcon";
import MyStanding from "@/components/MyStanding";
import LbPodium, { LbAvatar } from "@/components/LbPodium";
import { cookies } from "next/headers";
import { getLang } from "@/lib/lang";
import { asPeriod, BADGES, badgeFor, PERIODS, type Period } from "@/lib/leaderboard";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/leaderboard" }, title: "Leaderboard — students who share papers", description: "Students who shared previous year papers on Rewind, ranked by approved uploads. Monthly and all time." };

export default async function LeaderboardPage(props: { searchParams: Promise<{ p?: string }> }) {
  const searchParams = await props.searchParams;
  const lang = await getLang();const hi = lang === "hi";
  // With no tab chosen, open on this month, unless nobody has shared yet this month; then all time, so the first thing a
  // visitor sees is real people who shared, not an empty board.
  let period: Period = asPeriod(searchParams.p);
  const [firstRows, sum] = await Promise.all([getLeaderboard(period, 50), getLbSummary()]);let rows = firstRows;
  if (!searchParams.p && !rows.length && sum.students > 0) { period = "all"; rows = await getLeaderboard("all", 50); }
  const label = { week: "", month: hi ? "इस महीने" : "This month", all: hi ? "अब तक" : "All time" };
  // whole days left in this month in India: the board starts again on the 1st (0 on the last day: "tonight")
  const now = new Date(Date.now() + 5.5 * 3600_000), left = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate();
  const papers = (n: number) => (hi ? `${n} पेपर` : `${n} paper${n === 1 ? "" : "s"}`);

  return (
    <main className="wrap rw-page lb">
      <Hero title={hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"} art={<Doodle d="crown" size={210} />}
        lead={hi ? "हर अप्रूव्ड पेपर एक पॉइंट है। बोर्ड हर महीने की 1 तारीख को नया शुरू होता है।" : "Every approved paper is one point. The board starts fresh on the 1st of every month."}>
        <Link className="rw-btn ink" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
        <span className="hx-pill">{left === 0 ? (hi ? "नया बोर्ड आज रात से" : "New board tonight") : hi ? `नया बोर्ड ${left} दिन में` : `New board in ${left} day${left === 1 ? "" : "s"}`}</span>
        {sum.students >= 10 && <span className="hx-pill">{hi ? `${sum.students} स्टूडेंट्स ने ${sum.papers} पेपर शेयर किए` : `${sum.students} students shared ${sum.papers} papers`}</span>}
      </Hero>
      <div className="rw-split">
        <div>
          <nav className="rw-chips" aria-label={hi ? "समय" : "Period"}>
            {PERIODS.map((p) => <Link key={p} className="rw-chip" href={`/leaderboard?p=${p}`} aria-current={p === period ? "page" : undefined}>{label[p]}</Link>)}
          </nav>
          {rows.length === 0 ? (
            <div className="rw-card rw-blank">
              <Doodle d="crown" size={150} />
              <b>{hi ? `${label[period]} अभी बोर्ड खाली है` : `The board is empty ${period === "all" ? "so far" : label[period].toLowerCase()}`}</b>
              <span>{hi ? "पहला पेपर अपलोड करें और नंबर 1 बनें।" : "Upload the first paper and you're number 1."}</span>
              <Link className="rw-btn ink" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
            </div>
          ) : (
            <>
              <LbPodium rows={rows.slice(0, 3)} hi={hi} />
              {rows.length > 3 && <ol className="rw-card rw-lb-list" start={4}>
                {rows.slice(3).map((r) => { const b = badgeFor(r.papers); return (
                  <li key={r.rank + r.name}><span className="rk">{r.rank}</span><LbAvatar r={r} sm />
                    <span className="nm"><b>{r.name}{r.plus && <span className="sr">, Plus</span>}</b>{b && <small>{hi ? b.hi : b.en}</small>}</span>
                    <span className="pts">{papers(r.papers)}</span></li>); })}
              </ol>}
            </>
          )}
          <p className="rw-note">{hi ? "सिर्फ़ अप्रूव्ड पेपर गिने जाते हैं। नाम में पहला नाम और सरनेम का पहला अक्षर दिखता है, ईमेल कभी नहीं।" : "Only approved papers count. We show your first name and last initial, never your email."}</p>
        </div>
        <aside className="rw-aside">
          <MyStanding lang={lang} period={period} signedIn={!!(await cookies()).get("rw_me")?.value} />
          <Tiles row label={hi ? "कैसे चढ़ें" : "How to climb"} items={[
            { art: <Doodle d="plane" size={80} />, t: hi ? "पेपर अपलोड करें" : "Upload a paper", s: hi ? "फ़ोटो या PDF, कोई भी पिछला साल।" : "Photos or a PDF, any past year." },
            { art: <Scene d="cabinet" size={80} later />, t: hi ? "हम जाँचते हैं" : "We check it", s: hi ? "और सही जगह रखते हैं।" : "And file it in the right place." },
            { art: <Scene d="juniors" size={80} later />, t: hi ? "आपकी रैंक बढ़ती है" : "Your rank goes up", s: hi ? "और जूनियर्स उसे मुफ़्त पढ़ते हैं।" : "And juniors read it for free." },
          ]} />
        </aside>
      </div>
      <section className="rw-group">
        <h2 className="rw-h-sm">{hi ? "बैज" : "Badges"}</h2>
        <p className="rw-muted">{hi ? "हर अप्रूव्ड पेपर आपको आगे बढ़ाता है। बैज कुल (ऑल-टाइम) पेपर पर मिलते हैं।" : "Every approved paper moves you along the track. Badges count all-time papers."}</p>
        <ol className="lbx-track">{BADGES.map((b) => (
          <li key={b.at}><span className="ic"><BadgeIcon k={b.icon} size={20} /></span><b>{hi ? b.hi : b.en}</b><small>{hi ? `${b.at} पेपर` : `${b.at} paper${b.at > 1 ? "s" : ""}`}</small></li>))}
        </ol>
      </section>
    </main>
  );
}

