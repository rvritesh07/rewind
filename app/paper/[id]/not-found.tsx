import Link from "@/components/Link";
import NotFoundTitle from "@/components/NotFoundTitle";
import Doodle from "@/components/Doodle";
export const metadata = { title: "Paper not found", robots: { index: false } };
// a paper link that no longer works (removed, or merged with a copy): say so, and send them to search
export default function PaperNotFound() {
  return (
    <main className="wrap rw-state">
      <NotFoundTitle />
      <Doodle d="dog" />
      <h1>This paper isn&apos;t here any more</h1>
      <p>It was removed or merged with another copy. Try a search.</p>
      <div className="rw-state-acts"><Link className="rw-btn ink" href="/papers">Search papers</Link><Link className="rw-btn line" href="/">Home</Link></div>
    </main>
  );
}
