import Link from "@/components/Link";
import NotFoundTitle from "@/components/NotFoundTitle";
import Doodle from "@/components/Doodle";
import TeamKnock from "@/components/TeamKnock";
export const metadata = { title: "Page not found", robots: { index: false } };
export default function NotFound() {
  return (
    <main className="wrap rw-state">
      <NotFoundTitle /><TeamKnock />
      <Doodle d="ghost" />
      <h1>That page doesn&apos;t exist</h1>
      <p>The link may be old or mistyped.</p>
      <div className="rw-state-acts"><Link className="rw-btn ink" href="/papers">Search papers</Link><Link className="rw-btn line" href="/">Home</Link></div>
    </main>
  );
}
