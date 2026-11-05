import { ImageResponse } from "next/og";

// Preview picture for the homepage link.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Rewind — previous year question papers, free";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#1E4FD8", padding: 80, color: "#FFFFFF", fontFamily: "serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 44, fontWeight: 800, fontFamily: "sans-serif" }}>
          <div style={{ display: "flex", width: 64, height: 64, borderRadius: 16, background: "#FFD43B", color: "#16181D", alignItems: "center", justifyContent: "center", fontSize: 40 }}>«</div>rewind.
        </div>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 700, lineHeight: 1.05, marginTop: 40 }}>Every past paper,</div>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 700, lineHeight: 1.05, color: "#FFD43B" }}>all in one place.</div>
        <div style={{ display: "flex", fontSize: 34, marginTop: 30, color: "rgba(255,255,255,.85)", fontFamily: "sans-serif" }}>University, board and entrance exam papers — free PDF.</div>
      </div>
    ),
    size,
  );
}
