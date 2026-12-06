import { Bar, CardGrid } from "@/components/Skeleton";
/** The info pages' loading shape (About, Contact, Privacy, Terms, Refunds, Shipping, Removal): the same header
 *  (crumbs, title, lead) and sections of cards as InfoPage, so nothing jumps when the page arrives. Like
 *  every skeleton it only fades in after a short moment, so a fast load never shows it. */
export default function InfoLoading() {
  return (
    <main className="wrap rw-page info skl-page" role="status" aria-busy="true" aria-label="Loading">
      <Bar w={120} h={12} />
      <div className="rw-ph"><div><Bar w="min(360px, 75%)" h={44} r={10} style={{ marginTop: 20 }} /><Bar w="min(560px, 90%)" style={{ marginTop: 16 }} /><Bar w="min(380px, 60%)" style={{ marginTop: 8 }} /></div></div>
      {[4, 2].map((n, i) => <div key={i} className="info-sec"><Bar w={180} h={20} style={{ marginBottom: 14 }} /><CardGrid n={n} min={260} /></div>)}
    </main>);
}
