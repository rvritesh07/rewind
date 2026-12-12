import { Bar } from "@/components/Skeleton";
// the same header and card shapes SavedList shows while it reads the list, so the screen doesn't swap skeletons twice
export default function Loading() {
  return (
    <main className="wrap rw-page" role="status" aria-busy="true" aria-label="Loading">
      <header className="rw-ph"><div><Bar w={260} h={40} r={10} /><Bar w={140} h={16} style={{ marginTop: 14 }} /></div></header>
      <div className="pgrid">{[0, 1, 2, 3].map((i) => <div key={i} className="sv-sk"><span className="sv-sk-pic" /><span className="sv-sk-b"><i /><i /></span></div>)}</div>
    </main>
  );
}
