import { Backdrop, Brand, jpeg, OG } from "@/lib/og";

// Preview picture for links to the site itself (the menu's "Share Rewind", or anyone pasting the address).
export const size = OG;
export const contentType = "image/jpeg";
export const alt = "Rewind — every previous year paper, found for you. Free.";

export default async function Image() {
  return jpeg(
    <Backdrop>
      <div style={{ display: "flex", flexDirection: "column", padding: "60px 72px", width: "100%" }}>
        <Brand size={46} />
        <div style={{ display: "flex", flexDirection: "column", marginTop: 46, fontFamily: "Serif", fontSize: 92, lineHeight: 1, letterSpacing: -1, textShadow: "0 3px 18px rgba(8,30,80,0.45)" }}>
          <span>Every previous year paper,</span>
          <span style={{ fontStyle: "italic", color: "#FFE58A" }}>found for you.</span>
        </div>
        <div style={{ display: "flex", marginTop: 26, fontSize: 30, fontWeight: 500, color: "rgba(255,255,255,0.94)", textShadow: "0 2px 10px rgba(8,30,80,0.5)" }}>
          Boards · Entrance tests · University · Govt job exams
        </div>
        <div style={{ display: "flex", marginTop: "auto", alignSelf: "flex-start", padding: "12px 24px", borderRadius: 999, background: "rgba(255,255,255,0.94)", color: "#0E1A3A", fontSize: 26, fontWeight: 700 }}>
          Free to open and download · rewind-site.rkritesh2580.workers.dev
        </div>
      </div>
    </Backdrop>,
  );
}
