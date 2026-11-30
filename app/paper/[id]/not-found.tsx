import Link from "@/components/Link";
import NotFoundTitle from "@/components/NotFoundTitle";
export const metadata = { title: "Paper not found", robots: { index: false } };
// a paper link that no longer works (removed, or merged with a copy): say so, and send them to search
export default function PaperNotFound() {
  return (
    <main className="wrap" style={{ paddingBlock: 60 }}>
      <NotFoundTitle />
      <div className="empty"><h2>This paper isn&apos;t here any more</h2><p>It may have been removed or merged with another copy. Search for it by subject and year.</p>
        <p style={{ marginTop: 16 }}><Link className="btn btn-primary" href="/papers">Search papers</Link></p></div>
    </main>
  );
}
