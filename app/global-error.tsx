"use client";
// Last resort when even the site's frame fails: a plain page with a way back.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const dark = typeof document !== "undefined" && /(?:^|; )look=night/.test(document.cookie), ink = dark ? "#F2F1EC" : "#16181D"; // this page has no stylesheet
  return (
    <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", background: dark ? "#111214" : "#F7F6F2", color: ink, margin: 0 }}>
      <main style={{ maxWidth: 520, margin: "80px auto", padding: "0 20px", textAlign: "center" }}>
        <h1 style={{ fontSize: 24 }}>Rewind hit a problem</h1>
        <p style={{ color: dark ? "#C4C6CC" : "#4A4D56", lineHeight: 1.6 }}>Please try again in a moment.</p>
        <p style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button onClick={() => reset()} style={{ height: 44, padding: "0 18px", borderRadius: 12, border: 0, background: ink, color: dark ? "#111214" : "#fff", fontWeight: 700 }}>Try again</button>
          <a href="/" style={{ height: 44, lineHeight: "44px", padding: "0 18px", borderRadius: 12, border: `1px solid ${dark ? "#3B3F47" : "#D3CFC5"}`, color: ink, textDecoration: "none", fontWeight: 700 }}>Home</a>
        </p>
      </main>
    </body></html>);
}
