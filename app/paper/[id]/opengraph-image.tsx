import { ImageResponse } from "next/og";
import { getPaper } from "@/lib/data";
import { bodyLabel, bodyProgram } from "@/lib/util";

// The picture WhatsApp / Telegram / Instagram show when a paper link is shared: looks like the top of an exam paper.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Previous year question paper on Rewind";

export default async function Image({ params }: { params: { id: string } }) {
  const p = await getPaper(params.id);
  const org = p ? bodyLabel("en", p) : "Rewind";
  const line = p ? [bodyProgram(org, p.program) === org ? "" : p.program, /^semester/i.test(p.variant) ? p.variant : ""].filter(Boolean).join(" · ") : "";
  const subject = p ? p.subject : "Previous year question papers";
  const year = p ? String(p.year) : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#1E4FD8", padding: 48, fontFamily: "serif" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", background: "#FFFFFF", borderRadius: 18, padding: "44px 56px", position: "relative", boxShadow: "0px 30px 60px rgba(0,0,0,0.25)" }}>
          <div style={{ display: "flex", justifyContent: "center", fontSize: 34, fontWeight: 700, letterSpacing: 3, color: "#16181D", textAlign: "center", textTransform: "uppercase" }}>{org}</div>
          {line && <div style={{ display: "flex", justifyContent: "center", fontSize: 28, fontStyle: "italic", color: "#4B5877", marginTop: 10 }}>{line}</div>}
          <div style={{ display: "flex", justifyContent: "center", fontSize: subject.length > 40 ? 50 : 64, fontWeight: 700, color: "#0E1A3A", marginTop: 30, textAlign: "center", lineHeight: 1.15 }}>{subject}</div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "auto", paddingTop: 14, borderTop: "4px solid #16181D", fontSize: 28, color: "#16181D", fontFamily: "monospace" }}>
            <span>Question paper · Free PDF</span><span style={{ fontWeight: 700 }}>{year}</span>
          </div>
          <div style={{ position: "absolute", right: 46, top: 150, display: "flex", border: "5px solid #E0412F", color: "#E0412F", borderRadius: 12, padding: "6px 18px", fontSize: 30, fontWeight: 700, fontFamily: "monospace", transform: "rotate(-10deg)" }}>FREE</div>
        </div>
        <div style={{ position: "absolute", left: 64, bottom: 14, display: "flex", alignItems: "center", gap: 10, color: "#FFFFFF", fontSize: 26, fontFamily: "sans-serif", fontWeight: 700 }}>
          <div style={{ display: "flex", width: 30, height: 30, borderRadius: 8, background: "#FFD43B", color: "#16181D", alignItems: "center", justifyContent: "center", fontSize: 20 }}>«</div>
          rewind-pyq.vercel.app
        </div>
      </div>
    ),
    size,
  );
}
