import Link from "@/components/Link";
import BadgeIcon from "@/components/BadgeIcon";
import MyStanding from "@/components/MyStanding";
import { cookies } from "next/headers";
import type { LbRow } from "@/lib/leaderboard";
import { getLang } from "@/lib/lang";
import { asPeriod, BADGES, badgeFor, PERIODS, type Period } from "@/lib/leaderboard";
import { getLbSummary, getLeaderboard } from "@/lib/leaderboardServer";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/leaderboard" }, title: "Leaderboard — students who share papers", description: "Students who shared previous year papers on Rewind, ranked by approved uploads. Weekly, monthly and all time." };

export default async function LeaderboardPage(props: { searchParams: Promise<{ p?: string }> }) {
  const searchParams = await props.searchParams;
  const lang = await getLang();const hi = lang === "hi";
  // With no tab chosen, open on this week — unless nobody has shared yet this week; then all time, so the first thing a
  // visitor sees is real people who shared, not an empty board.
  let period: Period = asPeriod(searchParams.p);
  const [firstRows, sum] = await Promise.all([getLeaderboard(period, 50), getLbSummary()]);let rows = firstRows;
  if (!searchParams.p && !rows.length && sum.students > 0) { period = "all"; rows = await getLeaderboard("all", 50); }
  const label = { week: hi ? "इस हफ़्ते" : "This week", month: hi ? "इस महीने" : "This month", all: hi ? "अब तक" : "All time" };
  // whole days left before Monday 00:00 in India, when the weekly board starts again (0 on Sunday: "tonight")
  const reset = 6 - ((new Date(Date.now() + 5.5 * 3600_000).getUTCDay() + 6) % 7);
  const papers = (n: number) => (hi ? `${n} पेपर` : `${n} paper${n === 1 ? "" : "s"}`);

  return (
    <main className="wrap rw-page lb">
      <header className="rw-ph">
        <div><h1>{hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</h1>
          <p>{hi ? "हर अप्रूव्ड पेपर = एक पॉइंट। हफ़्ते की रैंकिंग हर सोमवार नई शुरू होती है।" : "Every approved paper is one point. The weekly board starts fresh every Monday."}</p></div>
        <Link className="rw-btn ink" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
      </header>
      <div className="rw-card lbx-stats">
        <div><b>{sum.students}</b><span>{hi ? "स्टूडेंट्स शेयर कर रहे" : sum.students === 1 ? "student sharing" : "students sharing"}</span></div>
        <div><b>{sum.papers}</b><span>{hi ? "पेपर शेयर हुए" : "papers shared"}</span></div>
        <div><b>{sum.week_papers}</b><span>{hi ? "इस हफ़्ते" : "this week"}</span></div>
        <div className="lbx-reset"><b>{reset === 0 ? (hi ? "आज रात" : "Tonight") : hi ? `${reset} दिन` : `${reset} day${reset === 1 ? "" : "s"}`}</b><span>{hi ? "हफ़्ते की रैंकिंग नई होने तक" : "until the weekly board resets"}</span></div>
      </div>
      <div className="rw-split">
        <div>
          <nav className="rw-chips" aria-label={hi ? "समय" : "Period"}>
            {PERIODS.map((p) => <Link key={p} className="rw-chip" href={`/leaderboard?p=${p}`} aria-current={p === period ? "page" : undefined}>{label[p]}</Link>)}
          </nav>
          {rows.length === 0 ? (
            <div className="rw-card rw-blank">
              <b>{hi ? `${label[period]} अभी बोर्ड खाली है` : `The board is empty ${period === "all" ? "so far" : label[period].toLowerCase()}`}</b>
              <span>{hi ? "पहला पेपर अपलोड करें और नंबर 1 बनें।" : "Upload the first paper and you're number 1."}</span>
              <Link className="rw-btn ink" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>
            </div>
          ) : (
            <>
              {/* the top three on a podium (1 in the middle); a place nobody holds yet is an open spot to claim */}
              <ol className="lbx-pod" aria-label={hi ? "टॉप 3" : "Top three"}>
                {[0, 1, 2].map((i) => { const r = rows[i]; const b = r && badgeFor(r.papers); return (
                  <li key={i} className={`p${i + 1}${r ? "" : " open"}`}>
                    {r ? <>{i === 0 && <Crown />}<LbAvatar r={r} /><b>{r.name}{r.plus && <PlusMark />}</b><small>{papers(r.papers)}{b ? ` · ${hi ? b.hi : b.en}` : ""}</small></>
                      : <><span className="lbx-ghost" aria-hidden="true">?</span><b>{hi ? "खाली जगह" : "Open spot"}</b><Link href="/upload">{hi ? "अपलोड करके पाएँ" : "Upload to claim it"}</Link></>}
                    <span className="lbx-step" aria-label={hi ? `रैंक ${i + 1}` : `Rank ${i + 1}`}>{i + 1}</span>
                  </li>); })}
              </ol>
              {rows.length > 3 && <ol className="rw-card rw-lb-list" start={4}>
                {rows.slice(3).map((r) => { const b = badgeFor(r.papers); return (
                  <li key={r.rank + r.name}><span className="rk">{r.rank}</span><LbAvatar r={r} sm />
                    <span className="nm"><b>{r.name}{r.plus && <PlusMark />}</b>{b && <small>{hi ? b.hi : b.en}</small>}</span>
                    <span className="pts">{papers(r.papers)}</span></li>); })}
              </ol>}
            </>
          )}
          <p className="rw-note">{hi ? "सिर्फ़ अप्रूव्ड पेपर गिने जाते हैं। नाम में पहला नाम और सरनेम का पहला अक्षर दिखता है, ईमेल कभी नहीं।" : "Only approved papers count. We show your first name and last initial, never your email."}</p>
        </div>
        <aside className="rw-aside">
          <MyStanding lang={lang} period={period} signedIn={!!(await cookies()).get("rw_me")?.value} />
          <div className="rw-card rw-aside-card">
            <h3>{hi ? "कैसे चढ़ें" : "How to climb"}</h3>
            <ol><li>{hi ? "पिछले साल के पेपर की फ़ोटो या PDF अपलोड करें।" : "Upload photos or a PDF of a past paper."}</li><li>{hi ? "हम जाँचकर सही जगह रखते हैं।" : "We check it and file it in the right place."}</li><li>{hi ? "अप्रूव होते ही आपकी रैंक बढ़ती है।" : "Once approved, your rank goes up."}</li></ol>
          </div>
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

// The student's Google photo when they signed in with Google; otherwise their two initials on a colour picked from
// their name (so two "R"s never look the same).
const TONES = ["#1E4FD8", "#0E8A6A", "#6A44C8", "#C2541A", "#B42E5C", "#2F7FA8"];
function LbAvatar({ r, sm = false }: { r: LbRow; sm?: boolean }) {
  const ini = (r.initials || r.name.replace(/[^A-Za-z\u0900-\u097F ]/g, "").split(/\s+/).map((w) => w[0] || "").join("").slice(0, 2) || "R").toUpperCase();
  let h = 0; for (const ch of r.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    // initials are always there underneath, so the circle is never empty while a photo loads (or if it fails)
    <span className={`lb-av${sm ? " sm" : ""}${r.avatar ? " pic" : ""}`} aria-hidden="true" style={{ background: TONES[h % TONES.length] }}>
      {ini}{r.avatar && <img src={r.avatar} alt="" referrerPolicy="no-referrer" width={66} height={66} />}
    </span>
  );
}

const Crown = () => <svg className="lbx-crown" viewBox="0 0 24 24" width="26" height="26" fill="#FFD43B" stroke="#16181D" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" /></svg>;

// Students on Plus get a small mark next to their name.
const PlusMark = () => <span className="plus-chip sm" title="Rewind Plus">Plus</span>;
