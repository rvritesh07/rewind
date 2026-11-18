// Shown while a list of papers loads: the list's own shape instead of a blank screen.
export default function Loading() {
  return (
    <main className="wrap sk-page" aria-busy="true" aria-label="Loading papers">
      <div className="sk-head" />
      <div className="sk-bar" />
      <div className="grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="sk-card"><span className="sk-cover" /><span className="sk-b w60" /><span className="sk-btn" /></div>)}</div>
    </main>);
}
