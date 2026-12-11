import { Bar } from "@/components/Skeleton";

// The account page's own outline while it loads (app/account/loading.tsx, and components/Account.tsx while it reads the
// session): the same banner, numbers and columns as the real page, so nothing jumps when it arrives. The picture and
// initial come from the rw_me cookie the header menu keeps (components/UserMenu.tsx), so they show at once.
export type Me = { a: string; i: string };

/** rw_me as the header menu wrote it ({ a: picture, i: initial }); anything else counts as no hint. */
export function parseMe(v?: string): Me | null {
  if (!v) return null;
  try {
    const m = JSON.parse(v.startsWith("%7B") ? decodeURIComponent(v) : v) as { a?: unknown; i?: unknown } | null;
    if (!m || typeof m !== "object") return null;
    return { a: typeof m.a === "string" && /^https:\/\//.test(m.a) ? m.a : "", i: typeof m.i === "string" ? m.i.slice(0, 2) : "" };
  } catch { return null; }
}

export default function AccountSkeleton({ me }: { me?: Me | null }) {
  return (
    <main className="wrap rw-page ac-pg" role="status" aria-busy="true" aria-label="Loading">
      <section className="ac-hero">
        <div className="ac-top">
          <span className="ac-av">{me?.a ? <img src={me.a} alt="" referrerPolicy="no-referrer" /> : (me?.i || "").toUpperCase()}</span>
          <div className="ac-id"><Bar w={170} h={22} r={8} /><Bar w={150} h={14} style={{ marginTop: 10 }} /></div>
        </div>
        <div className="rw-stats ac-stats">{[0, 1, 2].map((k) => <div key={k} className="rw-card"><Bar w={36} h={22} /><Bar w="70%" h={12} style={{ marginTop: 8 }} /></div>)}</div>
      </section>
      <div className="ac-cols">
        <div className="ac-main"><div className="ac-card ac-sk" /><div className="ac-card ac-sk" /></div>
        <div className="ac-aside"><div className="ac-card ac-sk tall" /><div className="ac-card ac-sk tall" /></div>
      </div>
    </main>);
}
