import Link from "next/link";
import BadgeIcon from "@/components/BadgeIcon";
import MyStanding from "@/components/MyStanding";
import { getLang } from "@/lib/lang";
import { asPeriod, BADGES, badgeFor, PERIODS, type Period } from "@/lib/leaderboard";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboard — students who share papers", description: "Students who shared previous year papers on Rewind, ranked by approved uploads. Weekly, monthly and all time." };

export default async function LeaderboardPage({ searchParams }: { searchParams: { p?: string } }) {
  const lang = getLang(); const hi = lang === "hi";
  // With no tab chosen, open on this week — unless nobody has shared yet this week; then all time, so the first thing a
  // visitor sees is real people who shared, not an empty board.
  let period: Period = asPeriod(searchParams.p);
  const [firstRows, sum] = await Promise.all([getLeaderboard(period, 50), getLbSummary()]); let rows = firstRows;
  if (!searchParams.p && !rows.length && sum.students > 0) { period = "all"; rows = await getLeaderboard("all", 50); }
  const label = { week: hi ? "इस हफ़्ते" : "This week", month: hi ? "इस महीने" : "This month", all: hi ? "अब तक" : "All time" };
  const podium = rows.slice(0, 3); const rest = rows.slice(3);
  const order = [1, 0, 2].filter((i) => podium[i]); // 2nd, 1st, 3rd
  const papers = (n: number) => (hi ? `${n} पेपर` : `${n} paper${n === 1 ? "" : "s"}`);

  return (
    <main className="v6 lb">
      <section className="lb-hero"><div className="wrap">
        <div className="lb-hero-t">
          <span className="eyebrow">{hi ? "पेपर हीरो" : "Paper Heroes"}</span>
          <h1>{hi ? <>जो पेपर शेयर करते हैं, <em>वो यहाँ हैं।</em></> : <>The students who share, <em>right here.</em></>}</h1>
          <p className="sub">{hi ? "हर अप्रूव्ड पेपर = लीडरबोर्ड पर एक पॉइंट। हफ़्ते की रैंकिंग हर सोमवार नई शुरू होती है, इसलिए कोई भी टॉप पर आ सकता है।" : "Every approved paper you upload is one point. The weekly board starts fresh every Monday, so anyone can reach the top."}</p>
          <div className="lb-stat">
            <span><b>{sum.students}</b>{hi ? "स्टूडेंट्स" : sum.students === 1 ? "student" : "students"}</span>
            <span><b>{sum.papers}</b>{hi ? "पेपर शेयर हुए" : "papers shared"}</span>
            <span><b>{sum.week_papers}</b>{hi ? "इस हफ़्ते" : "this week"}</span>
          </div>
        </div>
      </div></section>

      <div className="wrap lb-body">
        <div className="lb-main">
          <nav className="lb-tabs" aria-label={hi ? "समय" : "Period"}>
            {PERIODS.map((p) => <Link key={p} href={`/leaderboard?p=${p}`} aria-current={p === period ? "page" : undefined}>{label[p]}</Link>)}
          </nav>

          {rows.length === 0 ? (
            <div className="lb-empty">
              <h2>{hi ? `${label[period]} अभी बोर्ड खाली है` : `The board is empty ${period === "all" ? "so far" : label[period].toLowerCase()}`}</h2>
              <p>{hi ? "पहला पेपर अपलोड करें और नंबर 1 बनें।" : "Upload the first paper and you're number 1."}</p>
              <Link className="btn lb-up" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
            </div>
          ) : (<>
            <ol className={`lb-podium n${order.length}`} aria-label={hi ? "टॉप 3" : "Top 3"}>
              {order.map((i) => { const r = podium[i]; const b = badgeFor(r.papers); return (
                <li key={r.rank + r.name} className={`p${r.rank <= 3 ? r.rank : 3}`}>
                  <span className={`lb-medal m${Math.min(r.rank, 3)}`} aria-hidden="true">{r.rank}</span>
                  <span className="lb-av" aria-hidden="true">{r.name[0]}</span>
                  <b>{r.name}</b><small>{papers(r.papers)}</small>
                  {b && period === "all" && <i><BadgeIcon k={b.icon} size={14} /> {hi ? b.hi : b.en}</i>}
                  <span className="lb-step">#{r.rank}</span>
                </li>); })}
            </ol>
            {rest.length > 0 && <ol className="lb-list" start={4}>
              {rest.map((r) => <li key={r.rank + r.name}><span className="lb-rk">#{r.rank}</span><span className="lb-av sm" aria-hidden="true">{r.name[0]}</span><b>{r.name}</b><span className="lb-n">{papers(r.papers)}</span></li>)}
            </ol>}
          </>)}
          <p className="lb-note">{hi ? "सिर्फ़ अप्रूव्ड पेपर गिने जाते हैं। नाम में पहला नाम और सरनेम का पहला अक्षर दिखता है — ईमेल कभी नहीं।" : "Only approved papers count. We show your first name and last initial — never your email."}</p>
        </div>

        <aside className="lb-side">
          <MyStanding lang={lang} period={period} />
          <div className="lb-how">
            <h3>{hi ? "कैसे चढ़ें" : "How to climb"}</h3>
            <ol><li>{hi ? "पिछले साल के पेपर की फ़ोटो या PDF अपलोड करें।" : "Upload photos or a PDF of a past paper."}</li><li>{hi ? "हम जाँचकर सही जगह रखते हैं।" : "We check it and file it in the right place."}</li><li>{hi ? "अप्रूव होते ही आपकी रैंक बढ़ती है।" : "Once approved, your rank goes up."}</li></ol>
          </div>
        </aside>
      </div>
      <div className="wrap lb-track-wrap"><section className="lb-track" aria-label={hi ? "बैज" : "Badges"}>
        <div className="lb-track-head"><h3>{hi ? "बैज" : "Badges"}</h3><p>{hi ? "हर अप्रूव्ड पेपर आपको आगे बढ़ाता है। बैज कुल (ऑल-टाइम) पेपर पर मिलते हैं।" : "Every approved paper moves you along the track. Badges count all-time papers."}</p></div>
        <ol>{BADGES.map((b, i) => (
          <li key={b.at} style={{ ["--i" as string]: i }}>
            <span className="disc"><BadgeIcon k={b.icon} size={22} /></span>
            <b>{hi ? b.hi : b.en}</b>
            <small>{hi ? `${b.at} पेपर` : `${b.at} paper${b.at > 1 ? "s" : ""}`}</small>
          </li>))}
        </ol>
      </section></div>
    </main>
  );
}
