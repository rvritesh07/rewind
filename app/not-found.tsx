import Link from "next/link";
export default function NotFound() {
  return (
    <main className="wrap" style={{ paddingBlock: 60 }}>
      <div className="empty"><h3>That page isn&apos;t here</h3><p>The paper may have been moved or removed.</p>
        <p style={{ marginTop: 16 }}><Link className="btn btn-primary" href="/papers">Browse all papers</Link></p></div>
    </main>
  );
}
