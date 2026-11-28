// Shown while a list of papers loads: the list's own shape instead of a blank screen.
export default function Loading() {
  return (
    <main className="wrap sk-page" aria-busy="true" aria-label="Loading papers">
      <div className="sk-head" />
      <div className="sk-bar" />
      <div className="plist">{Array.from({ length: 8 }, (_, i) => <div key={i} className="prow sk-row"><span className="sk-b w60" /><span className="sk-b w40" /></div>)}</div>
    </main>);
}
