import { Bar, CardGrid } from "@/components/Skeleton";
/** The info pages' loading shape (About, Contact, Privacy, Terms, Refunds, Shipping, Removal): the same header
 *  card (sky strip, date, title, lead) and sections of cards as InfoPage, so nothing jumps when the page arrives. Like
 *  every skeleton it only fades in after a short moment, so a fast load never shows it. */
export default function InfoLoading() {
  return (
    <main className="wrap info skl-page" role="status" aria-busy="true" aria-label="Loading">
      <div className="info-top">
        <Bar h={120} r={0} />
        <div className="info-head"><Bar w={110} h={11} /><Bar w="min(320px, 75%)" h={30} r={10} style={{ marginTop: 12 }} /><Bar w="90%" style={{ marginTop: 14 }} /><Bar w="60%" style={{ marginTop: 8 }} /></div>
      </div>
      {[4, 2].map((n, i) => <div key={i} className="info-sec"><Bar w={180} h={20} style={{ marginBottom: 14 }} /><CardGrid n={n} min={260} /></div>)}
    </main>);
}
