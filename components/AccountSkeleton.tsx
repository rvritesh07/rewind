import { Bar } from "@/components/Skeleton";

// The account page's own outline while it loads (app/account/loading.tsx, and components/Account.tsx while it reads the
// session): the same picture, name and groups as the real page, so nothing jumps when it arrives. The picture and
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
    <main className="wrap rw-page me-pg" role="status" aria-busy="true" aria-label="Loading">
      <section className="me-top">
        <span className="me-av">{me?.a ? <img src={me.a} alt="" referrerPolicy="no-referrer" /> : (me?.i || "").toUpperCase()}</span>
        <Bar w={170} h={26} r={8} style={{ marginTop: 14 }} /><Bar w={190} h={15} style={{ marginTop: 10 }} />
      </section>
      <Bar h={68} r={16} />
      {[4, 4].map((n, k) => <section key={k}><Bar w={90} h={14} style={{ margin: "0 0 12px 4px" }} /><div className="me-group">{Array.from({ length: n }, (_, r) => <div key={r} className="me-row"><Bar w={120} h={15} /></div>)}</div></section>)}
    </main>);
}
