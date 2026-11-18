"use client";
// Last resort when even the site's frame fails: a plain page with a way back.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", background: "#F4F7FB", color: "#0E2240", margin: 0 }}>
      <main style={{ maxWidth: 520, margin: "80px auto", padding: "0 20px", textAlign: "center" }}>
        <h1 style={{ fontSize: 24 }}>Rewind hit a problem</h1>
        <p style={{ color: "#4A5A72", lineHeight: 1.6 }}>Please try again in a moment.</p>
        <p style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button onClick={() => reset()} style={{ height: 44, padding: "0 18px", borderRadius: 12, border: 0, background: "#1F6FEB", color: "#fff", fontWeight: 700 }}>Try again</button>
          <a href="/" style={{ height: 44, lineHeight: "44px", padding: "0 18px", borderRadius: 12, border: "1px solid #D5DEEA", color: "#0E2240", textDecoration: "none", fontWeight: 700 }}>Home</a>
        </p>
      </main>
    </body></html>);
}
