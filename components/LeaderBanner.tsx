import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import type { LbRow, LbSummary } from "@/lib/leaderboard";

// Banner that cheers on students who share papers. Shows this week's real leader, or invites the first one.
export default function LeaderBanner({ lang, top, sum, compact = false, noUpload = false }: { lang: Lang; top: LbRow[]; sum: LbSummary; compact?: boolean; noUpload?: boolean }) {
  const hi = lang === "hi"; const lead = top[0];
  const title = lead
    ? (hi ? <>इस हफ़्ते के पेपर हीरो: <em>{lead.name}</em></> : <>This week&apos;s Paper Hero: <em>{lead.name}</em></>)
    : (hi ? <>इस हफ़्ते के <em>पहले पेपर हीरो</em> बनें</> : <>Be this week&apos;s <em>first Paper Hero</em></>);
  const sub = lead
    ? (hi ? `${lead.papers} पेपर इस हफ़्ते शेयर किए। आपके एक पेपर से भी जूनियर्स की मदद होती है — लीडरबोर्ड पर अपना नाम लाएँ।` : `${lead.papers} paper${lead.papers > 1 ? "s" : ""} shared this week. Every paper you add helps your juniors — get your name on the board.`)
    : (hi ? "इस हफ़्ते अभी तक किसी ने पेपर नहीं डाला। एक पेपर अपलोड करें और लीडरबोर्ड पर सबसे ऊपर आएँ।" : "Nobody has shared a paper yet this week. Upload one and you're at the top of the board.");
  return (
    <section className={`lb-banner${compact ? " compact" : ""}`} aria-label={hi ? "लीडरबोर्ड" : "Leaderboard"}>
      <div className="lb-b-text">
        <span className="lb-b-eye">{hi ? "पेपर हीरो लीडरबोर्ड" : "Paper Hero leaderboard"}</span>
        <h2>{title}</h2>
        <p>{sub}</p>
        {sum.students >= 10 && <div className="lb-b-stats"><span>{hi ? <>अब तक <b>{sum.students}</b> स्टूडेंट्स ने <b>{sum.papers}</b> पेपर शेयर किए</> : <>So far, <b>{sum.students}</b> {sum.students === 1 ? "student has" : "students have"} shared <b>{sum.papers}</b> papers</>}</span></div>}
        <div className="lb-b-cta">
          {!noUpload && <Link className="btn lb-up" href="/upload">{hi ? "पेपर अपलोड करें" : "Upload a paper"}</Link>}
          <Link className="btn lb-see" href="/leaderboard">{hi ? "लीडरबोर्ड देखें" : "See the leaderboard"} →</Link>
        </div>
      </div>
    </section>
  );
}
