import Link from "@/components/Link";
import NotFoundTitle from "@/components/NotFoundTitle";
export const metadata = { title: "Page not found", robots: { index: false } };
export default function NotFound() {
  return (
    <main className="wrap" style={{ paddingBlock: 60 }}>
      <NotFoundTitle />
      <div className="empty"><h2>That page doesn&apos;t exist</h2><p>The link may be old or mistyped.</p>
        <p style={{ marginTop: 16, display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}><Link className="btn btn-primary" href="/papers">Search papers</Link><Link className="btn" href="/">Home</Link></p></div>
    </main>
  );
}
