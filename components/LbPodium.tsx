import Link from "@/components/Link";
import type { LbRow } from "@/lib/leaderboard";
import { badgeFor } from "@/lib/leaderboard";

// The top three on a podium (1 in the middle); a place nobody holds yet is an open spot to claim.
// Shared by the leaderboard page and the home page card, so both always look the same. `mini` is the smaller card size.
export default function LbPodium({ rows, hi, mini = false, label }: { rows: (LbRow | undefined)[]; hi: boolean; mini?: boolean; label?: string }) {
  const papers = (n: number) => (hi ? `${n} पेपर` : `${n} paper${n === 1 ? "" : "s"}`);
  return (
    <ol className={`lbx-pod${mini ? " mini" : ""}`} aria-label={label || (hi ? "टॉप 3" : "Top three")}>
      {[0, 1, 2].map((i) => { const r = rows[i]; const b = r && badgeFor(r.papers); return (
        <li key={i} className={`p${i + 1}${r ? "" : " open"}`}>
          {r ? <>{i === 0 && <Crown />}<LbAvatar r={r} /><b>{r.name}{r.plus && <span className="sr">, Plus</span>}</b><small>{papers(r.papers)}{b && !mini ? ` · ${hi ? b.hi : b.en}` : ""}</small></>
            : <><span className="lbx-ghost" aria-hidden="true">?</span><b>{hi ? "खाली जगह" : "Open spot"}</b><Link href="/upload">{hi ? "अपलोड करके पाएँ" : "Upload to claim it"}</Link></>}
          <span className="lbx-step" aria-label={hi ? `रैंक ${i + 1}` : `Rank ${i + 1}`}>{i + 1}</span>
        </li>); })}
    </ol>
  );
}

// The student's Google photo when they signed in with Google; otherwise their two initials on a colour picked from
// their name (so two "R"s never look the same).
const TONES = ["#1E4FD8", "#0E8A6A", "#3E6B2F", "#C2541A", "#B42E5C", "#2F7FA8"];
export function LbAvatar({ r, sm = false }: { r: LbRow; sm?: boolean }) {
  const ini = (r.initials || r.name.replace(/[^A-Za-zऀ-ॿ ]/g, "").split(/\s+/).map((w) => w[0] || "").join("").slice(0, 2) || "R").toUpperCase();
  let h = 0; for (const ch of r.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const face = (
    // initials are always there underneath, so the circle is never empty while a photo loads (or if it fails)
    <span className={`lb-av${sm ? " sm" : ""}${r.avatar ? " pic" : ""}`} aria-hidden="true" style={{ background: TONES[h % TONES.length] }}>
      {ini}{r.avatar && <img src={r.avatar} alt="" referrerPolicy="no-referrer" width={66} height={66} />}
    </span>
  );
  return r.plus ? <span className="lb-ring">{face}</span> : face; // on Plus: the same ring as around their picture in the header
}

const Crown = () => <svg className="lbx-crown" viewBox="0 0 24 24" width="26" height="26" fill="#FFD43B" stroke="#16181D" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" /></svg>;
