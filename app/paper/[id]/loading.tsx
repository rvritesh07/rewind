// Shown while a paper page loads: the page's own shape (title, the paper, the buttons) instead of a blank screen.
export default function Loading() {
  return (
    <main className="wrap sk-page" aria-busy="true" aria-label="Loading the paper">
      <div className="sk-row"><span className="sk-b w90" /><span className="sk-b w60" /><span className="sk-b w70" /></div>
      <div className="sk-head" />
      <div className="pbody">
        <div className="viewer has-pdf"><div className="pv-wait"><div className="pv-sheet"><span className="sk w60" /><span className="sk w40" /><span className="sk" /><span className="sk" /><span className="sk w80" /><span className="sk" /></div></div></div>
        <aside className="aside"><span className="sk-btn" /><span className="sk-btn" /><span className="sk-btn" /></aside>
      </div>
    </main>);
}
